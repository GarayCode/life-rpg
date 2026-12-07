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

## Layout

| Path | What |
| --- | --- |
| `src/engine` | Stat formulas, Heat, skills, Rank (no platform imports) |
| `src/game` | Mission pool and the daily mission board |
| `src/data` | Local game state, reducer, persistence, stat computation |
| `src/hud` | HUD palette and UI kit |
| `src/app` | Screens (Expo Router) |
| `supabase/migrations` | Database schema and RLS policies |

The theme, names and art are original; nothing is taken from existing games.
