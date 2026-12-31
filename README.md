# Bro

A gym habit tracker that works like a game. Log the machines, weights and reps you did, and the app rewards you for showing up, staying consistent and getting stronger. It runs on desktop and phone, and you can install it to your home screen.

## How the game works

- **Every workout earns up to 3 stars:** you showed up, you did the work (10+ sets), and you beat your last time (more weight or more reps on at least half your exercises).
- **Stars fill your level,** and levels never go down.
- **Train at least once a week to keep your streak alive.** Hit your weekly goal for a Perfect Week: bonus stars, and the longer your streak, the bigger the bonus.
- **Every machine has its own medal,** from Bronze to Master, earned by using it and getting stronger on it.

Records, 124 trophies, quarterly season medals and weekly challenges add to that. The top rank, Olympian, takes about 2,500 workouts: roughly 9 years at 5 days a week without a miss, or 18 at a solid 3. [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) has the full rules and the research behind them.

## What's in the app

- **Workout logger:** log live at the gym or afterwards. It shows your stars as you go and what it takes to beat your last time, fills in the next weight once you've hit the top of your rep range, keeps warm-ups out of your stats, and lets you change the exercise order when a machine is taken.
- **Routines:** save your coach's plan with sets and reps, numbered as the days of your rotation, and use it as a checklist at the gym. A short check points out what the rotation misses, such as a muscle with no work or more pushing than pulling, and adds a suggested exercise with one tap.
- **Exercise guide:** 135 exercises, including the usual glute work, with a description of how to recognize each machine, and photos or drawings of every one, plus your own machines with your own photos.
- **Progress:** history, charts for each exercise, a body map of the muscles you train each week, machine medals, a "lift someone" strength goal, and your body: weekly-average weight against a lean-gain, cut or maintain pace, tape measurements, and estimated body fat, lean mass and FFMI. Health numbers follow the profile's sex where the science differs.
- **Career:** your level and rank, season medals, your story so far, and trophies.
- **Bro's gym:** a 3D room that grows with your training. A machine appears with its first medal, loaded with your heaviest set, trophies fill a cabinet, and gym visits put up posters. Stars buy decor, walls, floors and clothes for Bro, and zones painted on the floor, like a real gym's, where new machines arrive. A whiteboard shows your next workout and walks you through the machines, and most things do something when you tap them. It has its own tab, Gym.
- **Extras:** import past workouts from memory, a bar and plates calculator, per-machine settings, and optional weather and Apple Watch data.

## How it's hosted and secured

| Piece | Where | Public? |
|---|---|---|
| The app (this repo) | GitHub Pages | Yes. It's only code, with no data and no secrets |
| Your data and photos | A Bro account on Supabase, sealed on your phone before upload | No. The server only ever holds sealed data |
| Who can sign up | A guest list kept by the owner | No |

- **End-to-end encrypted.** Your password is stretched on the phone (PBKDF2-SHA256, 600,000 rounds), then split into two unrelated values. One is a login secret, which is all Supabase ever checks. The other unlocks your data key: a random AES-256-GCM key, kept on the phone in a form that can't be read back out. Everything uploaded, the log and photos alike, is sealed with that key. The server, and the owner as its admin, see only your email, when you synced and how much you store.
- **A recovery key,** shown once at sign-up, unlocks the data key too. A forgotten password takes an emailed code plus the recovery key. Losing both loses the data, by design.
- **Backups:** every night the sealed data is copied to a private repo and kept for 30 days. Photos aren't backed up.
- **Settings** can export everything or delete the account. Its privacy page says what's stored and who can see it.
- **A strict Content-Security-Policy** lets the app talk only to its Supabase project, `api.github.com` and `api.open-meteo.com`.
- **Weather lookups** are optional and happen only when you tap 📍. They send Open-Meteo a location rounded to about 10 km, and the dates. No API key or account is involved, and you can always type the temperature by hand instead.

**The GitHub path** works until [A.7](ROADMAP.md#a7-retire-the-github-path--s) retires it:
- Your data lives in a private repo of your own, reached with a fine-grained token.
- The token is sealed on each device with a key derived from your PIN.
- 10 wrong PINs wipe the device's copy, and it locks itself after 8 hours by default.
- Every save is a commit.
- Setup refuses a public repo.

## Deploy (one time)

1. Create a **public** repo for the app (e.g. `gymxp`) and push this folder to its `main` branch.
2. In that repo: **Settings → Pages → Source: GitHub Actions**.
3. The workflow in `.github/workflows/deploy.yml` tests, builds and publishes it to `https://<you>.github.io/gymxp/`. Every push to `main` deploys.
4. Set up accounts as [docs/ACCOUNTS.md](docs/ACCOUNTS.md) describes: two Supabase projects (one live, one for testing), the database setup, the guest list and the nightly backup. Each project's URL and publishable key go in `src/lib/supabaseConfig.ts`, and the live project's host goes in the CSP in `vite.config.ts`.
5. **On iPhone:** open the site in Safari, tap Share, then **Add to Home Screen**. Create the account inside the installed app, not in Safari, because the two keep separate storage.

To let someone else in, add their email to the guest list ([docs/ACCOUNTS.md](docs/ACCOUNTS.md) has the steps).

## Apple Watch

Settings → ⌚ Apple Watch has step-by-step instructions for an iOS Shortcut. It uses the free *Actions* app's **Find Workouts** action, copies `dur=… kcal=… hr=… start=…` to the clipboard, and then you tap **Paste from Shortcut** in a workout. You can also type the numbers in by hand.

Minutes and calories go into your stats and count toward a few trophies. 30+ logged minutes also earn the second star on a day with fewer than 10 sets, such as a cardio day.

## Develop

```bash
npm install
npm run dev        # http://localhost:5173: ?demo for sample data (no account needed), ?demo&draft adds a workout in progress, ?demo#/room opens Bro's gym
npm test           # engine, trophies, merge, crypto, sync, parsing and the room
npm run build      # type check, then production build
npm run preview    # serve the build: the only local way to try the CSP and service worker
npm run calibrate -- backup.json   # score a backup from Settings → Export against the design's targets
```

- Local dev signs in to the test Supabase project, never the live one.
- The rules live in `src/lib/engine.ts` and `src/lib/trophies.ts`. Everything is recomputed from the raw log, so changing the rules re-scores your whole history.
- `scripts/import-exercises.mjs` regenerates `src/data/exercises.json` and the photos in `public/ex/` from [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (public domain). To add an exercise, edit its `CURATED` list and run it on the dataset's [`dist/exercises.json`](https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json).
- `npm run icons` re-renders the app icons, and `npm run drawings` the drawings of the exercises the dataset has no photos for.

## Documentation

- [ROADMAP.md](ROADMAP.md): what's shipped, what's next and in what order, the backlog, and every request.
- [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md): the progression system, Bro's gym, and the reasoning and research behind them.
- [docs/ACCOUNTS.md](docs/ACCOUNTS.md): the owner's manual steps for accounts, backups and adding people.
- [CLAUDE.md](CLAUDE.md): architecture and gotchas, for Claude Code and anyone else working on the code.
