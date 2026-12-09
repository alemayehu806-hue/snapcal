"""Food photo -> nutrition estimate. Run: GEMINI_API_KEY=... python3 server.py"""
import base64
import binascii
import hmac
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import spotify

API_KEY = os.environ.get("GEMINI_API_KEY", "")
# Free-tier model as of Dec 2026; override if Google retires it.
MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")
URL = "https://generativelanguage.googleapis.com/v1beta/interactions"
MAX_BYTES = 8 * 1024 * 1024  # base64 payload cap
MEDIA_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}

INGREDIENT = {
    "type": "object",
    "properties": {
        "name": {"type": "string"},
        "amount": {"type": "string"},
        "calories": {"type": "integer"},
        "protein_g": {"type": "integer"},
        "carbs_g": {"type": "integer"},
        "fat_g": {"type": "integer"},
    },
    "required": ["name", "amount", "calories", "protein_g", "carbs_g", "fat_g"],
}
INGREDIENTS_SCHEMA = {
    "type": "object",
    "properties": {"ingredients": {"type": "array", "items": INGREDIENT}},
    "required": ["ingredients"],
}
MAX_TEXT = 500

PICK = {
    "type": "object",
    "properties": {
        "name": {"type": "string"},
        "order": {"type": "string"},
        "why": {"type": "string"},
        "calories": {"type": "integer"},
        "protein_g": {"type": "integer"},
        "carbs_g": {"type": "integer"},
        "fat_g": {"type": "integer"},
    },
    "required": ["name", "order", "why", "calories", "protein_g", "carbs_g", "fat_g"],
}
EAT_OUT_SCHEMA = {
    "type": "object",
    "properties": {
        "picks": {"type": "array", "items": PICK},
        "avoid": {"type": "array", "items": {"type": "string"}},
        "tip": {"type": "string"},
    },
    "required": ["picks", "avoid", "tip"],
}
EAT_OUT_PROMPT = (
    "I'm on a fat-loss cut: 1700 kcal and 160 g protein a day. Today I have {kcal} kcal and {protein} g protein left. "
    "I'm eating at: {place}\n\n"
    "Give the 4 best orders there for my cut, best first: real menu items with exact customizations "
    "(sizes, swaps, sauce on the side), highest protein per calorie, fitting my remaining calories when possible. "
    "Use the restaurant's published nutrition when you know it; otherwise estimate. "
    "If it's a type of place rather than a chain, give typical dishes and how to order them. "
    "avoid: up to 4 short items to skip there. tip: one short ordering tip. Keep each why under 15 words."
)

SCHEMA = {
    "type": "object",
    "properties": {
        "is_food": {"type": "boolean"},
        "name": {"type": "string"},
        "calories": {"type": "integer"},
        "protein_g": {"type": "integer"},
        "carbs_g": {"type": "integer"},
        "fat_g": {"type": "integer"},
        "ingredients": {"type": "array", "items": INGREDIENT},
    },
    "required": ["is_food", "name", "calories", "protein_g", "carbs_g", "fat_g"],
}

PORT = int(os.environ.get("PORT", 8000))
APP_TOKEN = os.environ.get("APP_TOKEN", "").strip()  # shared password the app sends as X-App-Token; required when set
REDIRECT_URI = f"http://127.0.0.1:{PORT}/spotify/callback"  # must match the Spotify dashboard exactly

HYPE_SCHEMA = {
    "type": "object",
    "properties": {"hype": {"type": "array", "items": {"type": "integer"}}},
    "required": ["hype"],
}
HYPE_PROMPT = (
    "Below is a numbered list of songs from one person's Spotify. Pick the high-energy hype songs "
    "that would pump someone up to work out or lock in (aggressive rap, intense rock, EDM drops, "
    "anthems). Skip slow, sad, chill or romantic songs. Return at most 20 indices, best first.\n\n"
)
HYPE_TTL = 6 * 3600
_hype_cache = {"at": 0.0, "tracks": []}

PROMPT = (
    "Identify the food in this photo and estimate the nutrition for the whole visible portion. "
    "Also list each visible ingredient with its estimated amount (like '6 oz' or '1 cup') and its own nutrition; "
    "the ingredients should add up to the totals. "
    "If it is not food, set is_food to false, all numbers to 0 and ingredients to []."
)
INGREDIENTS_PROMPT = (
    "Split this food description into its ingredients and estimate nutrition for each at the stated amount. "
    "If no amount is given, assume one typical serving and say so in amount. "
    "Ignore anything that is not food or drink. Description:\n\n"
)


class AIError(Exception):
    pass


class QuotaError(AIError):
    pass


def ai_error_response(e: AIError) -> tuple[int, dict]:
    print("AI error:", e)
    if isinstance(e, QuotaError):
        return 429, {"error": "Free AI limit reached for now. Try again later, or build the meal by hand."}
    return 502, {"error": "AI service error, try again."}


def extract_result(interaction: dict, required=SCHEMA["required"]) -> dict:
    """Pull the JSON answer out of an Interactions API response."""
    if interaction.get("status") != "completed":
        raise AIError(f"AI did not finish (status: {interaction.get('status')})")
    for step in interaction.get("steps", []):
        if step.get("type") == "model_output":
            for part in step.get("content", []):
                if part.get("type") == "text":
                    data = json.loads(part["text"])
                    missing = [k for k in required if k not in data]
                    if missing:
                        raise AIError(f"AI response missing {missing}")
                    return data
    raise AIError("AI returned no answer")


def gemini_json(parts: list, schema: dict) -> dict:
    body = {
        "model": MODEL,
        "input": parts,
        "response_format": {"type": "text", "mime_type": "application/json", "schema": schema},
        "store": False,  # don't keep users' photos/songs on Google's side longer than needed
    }
    req = urllib.request.Request(
        URL,
        data=json.dumps(body).encode(),
        headers={"x-goog-api-key": API_KEY, "Content-Type": "application/json", "Api-Revision": "2026-05-20"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return extract_result(json.load(r), schema["required"])
    except urllib.error.HTTPError as e:
        if e.code == 429:  # Gemini free-tier quota
            raise QuotaError(f"Gemini HTTP 429: {e.read().decode(errors='replace')[:300]}")
        raise AIError(f"Gemini HTTP {e.code}: {e.read().decode(errors='replace')[:300]}")
    except (urllib.error.URLError, TimeoutError) as e:
        raise AIError(f"Could not reach Gemini: {e}")
    except (json.JSONDecodeError, KeyError) as e:
        raise AIError(f"Unreadable AI response: {e}")


def analyze(image_b64: str, media_type: str) -> dict:
    return gemini_json(
        [{"type": "text", "text": PROMPT}, {"type": "image", "data": image_b64, "mime_type": media_type}],
        SCHEMA,
    )


def ingredients_from_text(text: str) -> list[dict]:
    return gemini_json([{"type": "text", "text": INGREDIENTS_PROMPT + text}], INGREDIENTS_SCHEMA)["ingredients"]


def eat_out(place: str, kcal_left: int, protein_left: int) -> dict:
    return gemini_json([{"type": "text", "text": EAT_OUT_PROMPT.format(place=place, kcal=kcal_left, protein=protein_left)}], EAT_OUT_SCHEMA)


def validate_eat_out(body: dict) -> tuple[str, int, int]:
    """Trust boundary: the place goes into a prompt, so keep it short and the numbers sane."""
    place = body.get("place")
    if not isinstance(place, str) or not place.strip():
        raise ValueError("place is required")
    if len(place) > 100:
        raise ValueError("place: keep it under 100 characters")
    nums = []
    for k, lo, hi in (("kcal_left", -5000, 5000), ("protein_left", 0, 500)):
        v = body.get(k, 0)
        if not isinstance(v, int) or isinstance(v, bool) or not lo <= v <= hi:
            raise ValueError(f"{k} must be an integer from {lo} to {hi}")
        nums.append(v)
    return place.strip(), nums[0], nums[1]


def validate_text(body: dict) -> str:
    """Trust boundary for typed ingredients."""
    text = body.get("text")
    if not isinstance(text, str) or not text.strip():
        raise ValueError("text is required")
    if len(text) > MAX_TEXT:
        raise ValueError(f"keep it under {MAX_TEXT} characters")
    return text.strip()


def pick_hype(tracks: list[dict], indices) -> list[dict]:
    """Keep only valid, unique indices from the AI (it can hallucinate), max 20."""
    out, seen = [], set()
    for i in indices if isinstance(indices, list) else []:
        if isinstance(i, int) and not isinstance(i, bool) and 0 <= i < len(tracks) and i not in seen:
            seen.add(i)
            out.append(tracks[i])
    return out[:20]


def hype_tracks() -> list[dict]:
    if time.time() - _hype_cache["at"] < HYPE_TTL and _hype_cache["tracks"]:
        return _hype_cache["tracks"]
    tracks = spotify.my_tracks()
    if not tracks:
        return []
    listing = "\n".join(f"{i}. {t['title']} - {t['artist']}" for i, t in enumerate(tracks))
    picked = pick_hype(tracks, gemini_json([{"type": "text", "text": HYPE_PROMPT + listing}], HYPE_SCHEMA)["hype"])
    _hype_cache.update(at=time.time(), tracks=picked)
    return picked


def validate(body: dict) -> tuple[str, str]:
    """Trust boundary: reject anything that isn't a reasonably sized base64 image."""
    image, media_type = body.get("image"), body.get("media_type", "image/jpeg")
    if not isinstance(image, str) or not image:
        raise ValueError("image (base64 string) is required")
    if len(image) > MAX_BYTES:
        raise ValueError("image too large")
    if media_type not in MEDIA_TYPES:
        raise ValueError(f"media_type must be one of {sorted(MEDIA_TYPES)}")
    try:
        base64.b64decode(image, validate=True)
    except binascii.Error:
        raise ValueError("image is not valid base64")
    return image, media_type


class Handler(BaseHTTPRequestHandler):
    def _send(self, status: int, payload: dict):
        data = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _html(self, status: int, text: str):
        data = f"<html><body style='font-family:sans-serif;padding:40px'><h2>{text}</h2></body></html>".encode()
        self.send_response(status)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _authorized(self) -> bool:
        return not APP_TOKEN or hmac.compare_digest(self.headers.get("X-App-Token", ""), APP_TOKEN)

    def do_GET(self):
        url = urllib.parse.urlparse(self.path)
        if url.path == "/":
            return self._send(200, {"ok": True})  # health check; also wakes a sleeping free server
        if url.path.startswith("/spotify/") and self.client_address[0] not in ("127.0.0.1", "::1"):
            # Sign-in only from this Mac, so nobody else on the Wi-Fi can link their account.
            return self._send(403, {"error": "Open this on the Mac running the server."})
        try:
            if url.path == "/spotify/login":
                location = spotify.login_url(REDIRECT_URI)  # build first: it can raise before any bytes are sent
                self.send_response(302)
                self.send_header("Location", location)
                return self.end_headers()
            if url.path == "/spotify/callback":
                q = urllib.parse.parse_qs(url.query)
                if "error" in q:
                    return self._html(400, f"Spotify sign-in cancelled ({q['error'][0]}).")
                spotify.finish_login(q.get("state", [""])[0], q.get("code", [""])[0])
                _hype_cache.update(at=0.0, tracks=[])
                return self._html(200, "✅ Spotify connected. Go back to SnapCal and pull to refresh.")
            if url.path == "/hype":
                if not self._authorized():
                    return self._send(401, {"error": "wrong app token"})
                if not spotify.connected():
                    return self._send(404, {"error": "spotify not connected"})
                return self._send(200, {"tracks": hype_tracks()})
        except spotify.SpotifyError as e:
            print("Spotify error:", e)
            return self._send(502, {"error": str(e)})
        except AIError as e:
            return self._send(*ai_error_response(e))
        self._send(404, {"error": "not found"})

    def do_POST(self):
        if self.path not in ("/analyze", "/ingredients", "/eat-out"):
            return self._send(404, {"error": "not found"})
        if not self._authorized():
            return self._send(401, {"error": "wrong app token"})
        length = int(self.headers.get("Content-Length", 0))
        if length > MAX_BYTES + 1024:
            return self._send(413, {"error": "request too large"})
        try:
            body = json.loads(self.rfile.read(length) or b"{}")
            if not isinstance(body, dict):
                raise ValueError("send a JSON object")
            if self.path == "/ingredients":
                text = validate_text(body)
            elif self.path == "/eat-out":
                place, kcal_left, protein_left = validate_eat_out(body)
            else:
                image, media_type = validate(body)
        except (ValueError, json.JSONDecodeError) as e:
            return self._send(400, {"error": str(e)})
        try:
            if self.path == "/ingredients":
                return self._send(200, {"ingredients": ingredients_from_text(text)})
            if self.path == "/eat-out":
                return self._send(200, eat_out(place, kcal_left, protein_left))
            self._send(200, analyze(image, media_type))
        except AIError as e:
            self._send(*ai_error_response(e))


if __name__ == "__main__":
    if not API_KEY:
        raise SystemExit("Set GEMINI_API_KEY (free key: https://aistudio.google.com)")
    if not spotify.CLIENT_ID:
        print("Spotify off: set SPOTIFY_CLIENT_ID to use your own hype songs.")
    else:
        print(f"Connect Spotify on this Mac: http://127.0.0.1:{PORT}/spotify/login")
    port = PORT
    # 0.0.0.0 so your iPhone on the same Wi-Fi can reach it.
    if not APP_TOKEN:
        print("APP_TOKEN not set: anyone who can reach this server can use your Gemini quota.")
    else:  # fingerprint only, so a mismatched token can be spotted in the logs without printing it
        import hashlib
        print(f"APP_TOKEN set: {len(APP_TOKEN)} chars, sha256 {hashlib.sha256(APP_TOKEN.encode()).hexdigest()[:8]}", flush=True)
    # shortcut: token only, no rate limit; the token ships inside the app, so add a per-IP limit if the quota gets abused.
    print(f"Listening on :{port}")
    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()
