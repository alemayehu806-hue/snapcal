"""Food photo -> nutrition estimate. Run: GEMINI_API_KEY=... python3 server.py"""
import base64
import binascii
import hmac
import json
import os
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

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

# Shared accuracy rules: photo estimates were the weak spot (portion size and hidden oils).
ACCURACY = (
    "Be accurate like a dietitian. Use USDA FoodData Central values for the food as served (cooked weight unless it says raw). "
    "For a known chain or packaged item, use its published nutrition. "
    "Give each amount in everyday units plus grams, like '6 oz (170 g)'. "
    "Count hidden calories as their own ingredients: cooking oil or butter, sauces, dressings, cheese, drinks. "
    "Each ingredient's calories must match its macros: about 4 x protein + 4 x carbs + 9 x fat. "
)
PROMPT = (
    "Identify the food in this photo and estimate the nutrition for the whole visible portion. "
    "Judge portion size from what's around it: a dinner plate is about 10-11 inches across, a fork about 7 inches, a soda can 12 oz. "
    "List each ingredient with its estimated amount and its own nutrition; the totals must equal the sum of the ingredients. "
    + ACCURACY
    + "If it is not food, set is_food to false, all numbers to 0 and ingredients to []."
)
INGREDIENTS_PROMPT = (
    "Split this food description into its ingredients and estimate nutrition for each at the stated amount. "
    "If no amount is given, assume one typical serving and say so in amount. "
    "Ignore anything that is not food or drink. "
    + ACCURACY
    + "Description:\n\n"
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

    def _authorized(self) -> bool:
        return not APP_TOKEN or hmac.compare_digest(self.headers.get("X-App-Token", ""), APP_TOKEN)

    def do_GET(self):
        if urllib.parse.urlparse(self.path).path == "/":
            return self._send(200, {"ok": True})  # health check; also wakes a sleeping free server
        self._send(404, {"error": "not found"})

    def do_POST(self):
        if self.path not in ("/analyze", "/ingredients", "/eat-out"):
            return self._send(404, {"error": "not found"})
        if not self._authorized():
            return self._send(401, {"error": "wrong app token"})
        try:
            length = int(self.headers.get("Content-Length", 0))
            if not 0 <= length <= MAX_BYTES + 1024:
                return self._send(413, {"error": "request too large"})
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
