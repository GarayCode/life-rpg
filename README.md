# Life RPG

Your real life as an open-city RPG. Four stats (Health, Money, Skills, Reputation) are computed from synced and logged data; missions push them up, Heat pulls XP down.

One TypeScript codebase for iOS, Android and web (Expo + Expo Router), with Supabase as the backend.

## Status: M0 Foundations

- Stat engine (`src/engine`): pure, tested functions for all four stats, Heat, skill levels and Rank. Same code will run in the nightly server job.
- HUD, Missions, Log and Account screens; data saved on the device.
- Supabase schema with Row Level Security (`supabase/migrations`), email sign-in link when keys are set.

Next: M1 Health sync (HealthKit, Health Connect), M2 Money (Plaid), M3 Skills and Reputation, M4 private beta, M5 public release.

## Run it

```bash
npm install
npm run web        # or: npm run ios / npm run android (Expo Go is fine until M1 adds native modules)
npm test           # stat engine and mission tests
npm run typecheck
```

## Supabase (optional for now)

1. Create a project at supabase.com.
2. Apply `supabase/migrations/*.sql` (Supabase CLI: `supabase db push`, or paste into the SQL editor).
3. Copy `.env.example` to `.env.local` and fill in the project URL and anon key.

Without keys the app runs fully on-device.

## Google Calendar import (web)

Today's appointments show up in Today's Missions as optional missions. Edit (title, time, place) on an appointment writes back to Google Calendar; nothing else is ever changed there. Remove only hides it in the app.

1. In Google Cloud, create a project, enable the Google Calendar API, set the OAuth consent screen to External / Testing and add yourself as a test user.
2. Create an OAuth client ID of type Web application with authorised JavaScript origin `http://localhost:8081`.
3. Put the client ID in `.env.local` as `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=...` and restart `npm run web`.
4. Tap Connect Google Calendar once (Missions or Account). After that, today's appointments import automatically: on open, every 15 minutes, and when you return to the tab. When the hour-long Google token runs out, your next tap anywhere in the app renews it.

## Layout

| Path | What |
| --- | --- |
| `src/engine` | Stat formulas, Heat, skills, Rank (no platform imports) |
| `src/game` | Mission pool and the daily mission board |
| `src/data` | Local game state, reducer, persistence, stat computation |
| `src/hud` | HUD palette and UI kit |
| `src/map` | Map tab: Google Maps with a night-city style, Google geocoding (cached up to 30 days) and Routes API drive planning |
| `src/app` | Screens (Expo Router) |
| `supabase/migrations` | Database schema and RLS policies |

The theme, names and art are original; nothing is taken from existing games.
