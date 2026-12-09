# 🎄 Photoadvent

A private mobile-first, light-themed festive leaderboard and daily Advent progress log built with Next.js for Vercel. Static photos live in the repository while quiz configuration and daily results (`advent.json`) are stored in private Vercel Blob Storage.

## Features

- **Top-3 Medal Leaderboard (Gold, Silver, Bronze)**: Automatically calculates scores from daily correct guesses and groups tied players into Gold (`🥇`), Silver (`🥈`), and Bronze (`🥉`) rows, with an expandable drawer for players ranked 4th+ and lightning badges showing how many times a player was first to solve a day.
- **Instagram Nicknames & Cached Profile Icons**: Displays `@handle` badges with circular profile photos fetched on first request via `/api/avatar/[username]` and cached in memory, `/tmp`, and Vercel's Edge CDN (`Cache-Control: s-maxage=604800`), with a festive monogram SVG fallback if Instagram blocks cloud IPs.
- **Advent Progress Log**: Highlights today's mystery photo (with tap-to-zoom lightbox and optional Instagram DM link) and lists previous days in reverse chronological order with each country answer and a unified expandable `"Solved by"` list (showing the first solver with a lightning badge and a `+N` toggle for additional solvers, or `"Not solved"` when empty).
- **Mobile-First Light Festive Design**: Warm snow-white background with subtle Christmas & New Year accents (`🎄❄️✨🥂🎁🎆`).

## Config & Data Storage (Vercel Blob Storage)

Quiz configuration and results (`advent.json`) are loaded dynamically at request time via `loadAdventData()` in `src/lib/advent-server.ts`:

- **Production / Vercel Blob (`BLOB_READ_WRITE_TOKEN` set)**: Reads `advent.json` from a **private** Vercel Blob store (`access: "private"`). If the blob read fails or is missing, it falls back to `data/advent.json` bundled in the repository.
- **Local Development (`BLOB_READ_WRITE_TOKEN` unset)**: Reads `data/advent.json` directly from the repository (with live reload in `next dev` via `/api/dev-watch`).


## Update Workflow

1. **Add photos (and optional pre-cached avatars) via Git**:
   - Place each day's photo in `public/photos/` (e.g. `public/photos/day-03.jpg`).
   - Optionally pre-cache Instagram avatars locally into `public/avatars/`:
     ```bash
     npm run sync-avatars
     ```
   - Commit and push to deploy the static assets to Vercel:
     ```bash
     git add public/photos public/avatars
     git commit -m "Add Day 3 photo"
     git push
     ```

2. **Update quiz config & daily progress via API**:
   All mutation endpoints validate payloads with Zod (`src/lib/advent-validation.ts`), use ETag conditional writes (`ifMatch`) to prevent concurrent overwrites, and require `x-update-key: <ADVENT_UPDATE_KEY>`:
   - `GET /api/advent` — Fetch the current `advent.json` from private Vercel Blob Storage (`no-store`).
   - `POST /api/add-day` — Body: `[dayId]` (e.g. `[3]`). Appends a new day entry (`country: null`, `winners: []`, `photo: "/photos/day-XX.jpg"`).
   - `POST /api/add-winners` — Body: `[username, dayId]` (e.g. `["wanderlust.anna", 3]`). Appends a solver to the day's `winners` array (the first solver listed receives the first-to-solve lightning badge).
   - `POST /api/set-answer` — Body: `[countryName, dayId]` (e.g. `["Japan", 3]`). Sets the day's `country` answer (returns `409` if already set).
   - `POST /api/replace-advent` — Body: full `advent.json` document. Validates and replaces the existing `advent.json` blob (requires `advent.json` to already exist in the Blob store).

   `advent.json` structure:
   ```json
   {
     "title": "Photoadvent",
     "subtitle": "",
     "seasonLabel": "Advent 2026",
     "hostHandle": "your_instagram_handle",
     "totalDays": 24,
     "players": {},
     "days": [
       {
         "day": 2,
         "date": "2026-12-02",
         "photo": "/photos/day-02.jpg",
         "country": "Japan",
         "winners": ["wanderlust.anna", "marco_lens", "elena.roams"]
       }
     ]
   }
   ```
   Set `"hostHandle"` to link `"Submit a guess"` to `https://ig.me/m/<handle>`, or set `"submitGuessUrl"` to override with a custom URL.

## Local Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. Without `BLOB_READ_WRITE_TOKEN`, the app reads from `data/advent.json`.

## Copyright and licensing

All rights reserved.

The source code and original project materials are proprietary.
Personal photographs and other media assets remain the exclusive
property of their respective copyright holders.

No license is granted to reproduce, redistribute, modify, or
otherwise use these materials without prior written permission.

Third-party dependencies remain subject to their respective licenses.
