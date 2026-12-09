# SnapCal

An AI calorie tracker for iPhone, built for a personal cut. Snap a photo of a meal, and AI estimates calories and macros per ingredient. Then adjust servings and log it.

Built with Expo (React Native) and a small Python server that calls Google Gemini. Free to run: Expo free plan, Render free plan, Gemini free tier.

## Features

- **Photo logging.** AI breaks a meal photo into ingredients with calories, protein, carbs and fat. You can edit amounts, remove items, and pick servings (½×, 1×, 1.5×, 2×).
- **Build a meal from ingredients.** Type "6 oz chicken, 1 cup rice" and save it to My meals for one-tap reuse.
- **Barcode scanner.** Scan packaged food; nutrition comes from Open Food Facts.
- **Eat Out.** Name a restaurant and get the best orders for the calories and protein you have left today.
- **Eating window.** Noon–6 PM schedule with meal and snack reminders, plus an "I'm hungry" list of snacks or fasting tips.
- **Weight trend.** 30-day chart with a 7-day average. If the average stalls for 2 weeks, the calorie target drops automatically.
- **Lock-in motivation.** Daily score, streaks, milestones, a motivational speech and hype music.
- **Data backup.** Copy and paste all logs between installs.

## How it works

```
iPhone (Expo Go) ──photo/text + app token──▶ Python server (Render) ──▶ Gemini API
        │                                                  │
        └── meals & weigh-ins saved on the phone           └── Gemini key lives only here
```

The phone never holds the Gemini key. The server checks a shared app token, validates every request, and asks Gemini for structured JSON.

## Project layout

- `app/`: Expo app. Pure logic lives in `goals.js`, `meal.js` and `backup.js`, each with a `*.test.mjs`.
- `backend/`: Python server with no third-party packages. Endpoints: `POST /analyze`, `/ingredients`, `/eat-out`.
- `render.yaml`: free Render deployment.

## Run it yourself

1. **Server.** Deploy `render.yaml` on [Render](https://render.com). Set `GEMINI_API_KEY` (free key from [AI Studio](https://aistudio.google.com)) and `APP_TOKEN` (any long random string). To run it locally instead: `cd backend && GEMINI_API_KEY=... APP_TOKEN=... python3 server.py`.
2. **App.** In your Expo project's environment variables, set `EXPO_PUBLIC_API_URL` (the server address) and `EXPO_PUBLIC_APP_TOKEN` (the same token), plus your `EXPO_PUBLIC_START_LB` and `EXPO_PUBLIC_GOAL_LB`. Then:
   ```bash
   cd app && npm install && npx expo start
   ```
3. **Publish to your phone** so it works without the laptop:
   ```bash
   cd app && npx eas-cli update --channel main --platform ios --environment production
   ```

Tests:
```bash
cd backend && python3 test_server.py
cd app && node goals.test.mjs && node meal.test.mjs && node backup.test.mjs
```

## Notes

- Calorie estimates from photos are rough; weigh food when it matters. Not medical advice.
- On Gemini's free tier, Google may use requests to improve its products.
- The free Render server sleeps after about 15 minutes idle, so the first request after a break takes up to a minute. The app pings it when opened to wake it early.
- Optional Spotify hype songs only work with the server running locally (see `backend/spotify.py`).
