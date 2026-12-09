from server import AIError, extract_result, validate, validate_eat_out, validate_text

assert validate({"image": "aGk=", "media_type": "image/png"}) == ("aGk=", "image/png")
for bad in [{}, {"image": ""}, {"image": "!!notb64"}, {"image": "aGk=", "media_type": "text/html"}]:
    try:
        validate(bad)
        raise AssertionError(f"accepted {bad}")
    except ValueError:
        pass

# Shape from Google's documented Interaction example
answer = '{"is_food": true, "name": "Pizza", "calories": 285, "protein_g": 12, "carbs_g": 36, "fat_g": 10}'
ok = {"status": "completed", "steps": [{"type": "model_output", "content": [{"type": "text", "text": answer}]}]}
assert extract_result(ok)["calories"] == 285
for bad in [{"status": "incomplete", "steps": []}, {"status": "completed", "steps": []},
            {"status": "completed", "steps": [{"type": "model_output", "content": [{"type": "text", "text": '{"name": "x"}'}]}]}]:
    try:
        extract_result(bad)
        raise AssertionError(f"accepted {bad}")
    except AIError:
        pass
assert validate_text({"text": " 2 eggs "}) == "2 eggs"
for bad in ({}, {"text": "  "}, {"text": 5}, {"text": "x" * 501}):
    try:
        validate_text(bad)
        raise AssertionError(bad)
    except ValueError:
        pass
assert validate_eat_out({"place": " Chipotle ", "kcal_left": 900, "protein_left": 80}) == ("Chipotle", 900, 80)
assert validate_eat_out({"place": "Subway"}) == ("Subway", 0, 0)
for bad in ({}, {"place": ""}, {"place": "x" * 101}, {"place": "a", "kcal_left": "9"},
            {"place": "a", "kcal_left": True}, {"place": "a", "protein_left": -1}):
    try:
        validate_eat_out(bad)
        raise AssertionError(bad)
    except ValueError:
        pass
print("ok")

# --- Spotify + hype ---
import base64, hashlib, urllib.parse
import spotify
from server import pick_hype

tracks = [{"title": f"t{i}", "artist": "a", "uri": f"spotify:track:{i}"} for i in range(5)]
assert [t["title"] for t in pick_hype(tracks, [3, 3, 0, 99, -1, "2", True, 1])] == ["t3", "t0", "t1"]
assert pick_hype(tracks, "junk") == []
assert len(pick_hype([dict(t, uri=str(i)) for i, t in enumerate(tracks * 10)], list(range(50)))) == 20

top = {"items": [{"name": "A", "uri": "u1", "artists": [{"name": "X"}, {"name": "Y"}]}, {"name": "", "uri": "u9"}]}
saved = {"items": [{"track": {"name": "A", "uri": "u1", "artists": []}}, {"track": None}, {"track": {"name": "B", "uri": "u2", "artists": [{"name": "Z"}]}}]}
assert spotify.parse_tracks(top, saved) == [{"title": "A", "artist": "X, Y", "uri": "u1"}, {"title": "B", "artist": "Z", "uri": "u2"}]

spotify.CLIENT_ID = "test-client"
q = urllib.parse.parse_qs(urllib.parse.urlparse(spotify.login_url("http://127.0.0.1:8000/spotify/callback")).query)
verifier = spotify._pending[q["state"][0]][0]
assert 43 <= len(verifier) <= 128
assert q["code_challenge"][0] == base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
assert q["code_challenge_method"] == ["S256"] and q["scope"] == ["user-top-read user-library-read"]
try:
    spotify.finish_login("wrong-state", "code")
    raise AssertionError("accepted bad state")
except spotify.SpotifyError:
    pass
print("ok spotify")

# Gemini quota errors become a clear 429 for the app; other AI errors stay 502.
from server import AIError, QuotaError, ai_error_response
assert ai_error_response(QuotaError("x"))[0] == 429
assert ai_error_response(AIError("x")) == (502, {"error": "AI service error, try again."})
print("ok quota")
