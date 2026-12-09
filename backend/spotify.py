"""Spotify sign-in (Authorization Code + PKCE, no client secret) and reading your top/liked songs."""
import base64
import hashlib
import json
import os
import secrets
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

CLIENT_ID = os.environ.get("SPOTIFY_CLIENT_ID", "")
SCOPES = "user-top-read user-library-read"
TOKEN_FILE = Path(__file__).with_name("spotify_tokens.json")  # your tokens, readable only by you
_pending: dict[str, tuple[str, str, float]] = {}  # state -> (verifier, redirect_uri, created_at)


class SpotifyError(Exception):
    pass


def login_url(redirect_uri: str) -> str:
    if not CLIENT_ID:
        raise SpotifyError("Set SPOTIFY_CLIENT_ID before starting the server.")
    verifier = secrets.token_urlsafe(72)[:96]  # 43-128 chars from the allowed set
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    state = secrets.token_urlsafe(16)
    now = time.time()
    for s, (_, _, t) in list(_pending.items()):
        if now - t > 600:
            del _pending[s]
    _pending[state] = (verifier, redirect_uri, now)
    return "https://accounts.spotify.com/authorize?" + urllib.parse.urlencode({
        "client_id": CLIENT_ID,
        "response_type": "code",
        "redirect_uri": redirect_uri,
        "state": state,
        "scope": SCOPES,
        "code_challenge_method": "S256",
        "code_challenge": challenge,
    })


def _token_request(fields: dict) -> dict:
    req = urllib.request.Request(
        "https://accounts.spotify.com/api/token",
        data=urllib.parse.urlencode(fields).encode(),
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        body = e.read().decode(errors="replace")[:300]
        if "invalid_grant" in body:  # refresh token dead: forget it so the user can sign in again
            TOKEN_FILE.unlink(missing_ok=True)
        raise SpotifyError(f"Spotify token error {e.code}: {body}")
    except (urllib.error.URLError, TimeoutError) as e:
        raise SpotifyError(f"Could not reach Spotify: {e}")


def _save(tok: dict, old_refresh: str | None = None):
    data = {
        "access_token": tok["access_token"],
        "refresh_token": tok.get("refresh_token") or old_refresh,  # Spotify may not return a new one
        "expires_at": time.time() + tok.get("expires_in", 3600),
    }
    TOKEN_FILE.write_text(json.dumps(data))
    os.chmod(TOKEN_FILE, 0o600)


def finish_login(state: str, code: str):
    pending = _pending.pop(state, None)
    if not pending or time.time() - pending[2] > 600:
        raise SpotifyError("Sign-in link expired or invalid. Open /spotify/login again.")
    verifier, redirect_uri, _ = pending
    _save(_token_request({
        "grant_type": "authorization_code",
        "code": code,
        "redirect_uri": redirect_uri,
        "client_id": CLIENT_ID,
        "code_verifier": verifier,
    }))


def connected() -> bool:
    return TOKEN_FILE.exists()


def _access_token() -> str:
    if not TOKEN_FILE.exists():
        raise SpotifyError("Spotify not connected")
    data = json.loads(TOKEN_FILE.read_text())
    if data["expires_at"] < time.time() + 60:
        _save(_token_request({
            "grant_type": "refresh_token",
            "refresh_token": data["refresh_token"],
            "client_id": CLIENT_ID,
        }), data["refresh_token"])
        data = json.loads(TOKEN_FILE.read_text())
    return data["access_token"]


def _get(path: str) -> dict:
    req = urllib.request.Request("https://api.spotify.com/v1" + path, headers={"Authorization": f"Bearer {_access_token()}"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        hint = " (add your Spotify email under Users Management in the developer dashboard)" if e.code == 403 else ""
        raise SpotifyError(f"Spotify API {e.code} on {path}{hint}: {e.read().decode(errors='replace')[:200]}")
    except (urllib.error.URLError, TimeoutError) as e:
        raise SpotifyError(f"Could not reach Spotify: {e}")


def parse_tracks(top: dict, saved: dict) -> list[dict]:
    """Merge top tracks and liked songs, dropping duplicates and junk entries."""
    seen, out = set(), []
    candidates = list(top.get("items") or []) + [i.get("track") for i in saved.get("items") or []]
    for t in candidates:
        if not t or not t.get("uri") or not t.get("name") or t["uri"] in seen:
            continue
        seen.add(t["uri"])
        artists = ", ".join(a.get("name", "") for a in t.get("artists") or [] if a.get("name"))
        out.append({"title": t["name"], "artist": artists, "uri": t["uri"]})
    return out


def my_tracks() -> list[dict]:
    return parse_tracks(_get("/me/top/tracks?limit=50&time_range=short_term"), _get("/me/tracks?limit=50"))
