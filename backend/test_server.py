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

# --- App token: the only thing keeping strangers off the Gemini quota ---
import server
from types import SimpleNamespace

server.APP_TOKEN = "right-token"
auth = lambda headers: server.Handler._authorized(SimpleNamespace(headers=headers))
assert auth({"X-App-Token": "right-token"})
for bad in [{}, {"X-App-Token": ""}, {"X-App-Token": "wrong"}, {"X-App-Token": "right-token "}]:
    assert not auth(bad), bad
server.APP_TOKEN = ""  # unset token means open (local dev only)
assert auth({})
print("ok token")

# Gemini quota errors become a clear 429 for the app; other AI errors stay 502.
from server import AIError, QuotaError, ai_error_response
assert ai_error_response(QuotaError("x"))[0] == 429
assert ai_error_response(AIError("x")) == (502, {"error": "AI service error, try again."})
print("ok quota")
