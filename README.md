# 🎄 Photoadvent

A private mobile-first, light-themed festive leaderboard and daily Advent progress log built with Next.js for Vercel. Update your daily quiz results with Git.

## Features

- **Top-3 Medal Leaderboard (Gold, Silver, Bronze)**: Automatically calculates scores from daily correct guesses and groups tied players into Gold (`🥇`), Silver (`🥈`), and Bronze (`🥉`) rows, with an expandable drawer for players ranked 4th+.
- **Instagram Nicknames & Cached Profile Icons**: Displays `@handle` badges with circular profile photos fetched on first request via `/api/avatar/[username]` and cached in memory, `/tmp`, and Vercel's Edge CDN (`Cache-Control: s-maxage=604800`), with a festive monogram SVG fallback if Instagram blocks cloud IPs.
- **Advent Progress Log**: Highlights today's mystery photo (with tap-to-zoom lightbox and optional clue/Instagram link) and lists previous days in reverse chronological order with each country answer and an expandable list of correct guessers (compact by default, full list on tap/click).
- **Mobile-First Light Festive Design**: Warm snow-white background with subtle Christmas & New Year accents (`🎄❄️✨🥂🎁🎆`).

## Daily Git Update Workflow

Each day:

1. **Configure your Instagram DM link** in `data/advent.json`:
   Set `"hostHandle"` to your Instagram username (links `"Submit a guess"` to `https://ig.me/m/<handle>`), or set `"submitGuessUrl"` to override with any custom URL.

2. **Reveal yesterday's answer** in `data/advent.json`:
   Set `"country"` (country name only) and list the Instagram handles in `"winners"`:
   ```json
   {
     "day": 2,
     "photo": "/photos/day-02.jpg",
     "country": "Japan",
     "winners": ["wanderlust.anna", "marco_lens", "elena.roams"]
   }
   ```
2. **Add today's photo (and optional live solvers)**:
   - Place the portrait image in `public/photos/` (e.g. `public/photos/day-03.jpg`).
   - Append a new entry to `"days"` in `data/advent.json` with `"country": null` and `"winners": []` (you can add handles to `"winners"` as people solve it during the day before revealing `"country"`).
3. **(Optional) Pre-cache Instagram avatars locally**:
   ```bash
   npm run sync-avatars
   ```
   This saves fetched avatars into `public/avatars/` so they are committed in Git and served instantly even if Instagram rate-limits serverless IPs.
4. **Commit and push**:
   ```bash
   git add data/advent.json public/photos public/avatars
   git commit -m "Day 5 photo + Day 4 winners"
   git push
   ```
   Vercel automatically rebuilds and redeploys in seconds.

## Local Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Deploying to Vercel

1. Push this repository to GitHub/GitLab/Bitbucket.
2. Import the repository in [Vercel](https://vercel.com/new) (Next.js preset is auto-detected; no environment variables required).
3. Every `git push` updates the live leaderboard automatically.


## Copyright and licensing

All rights reserved.

The source code and original project materials are proprietary.
Personal photographs and other media assets remain the exclusive
property of their respective copyright holders.

No license is granted to reproduce, redistribute, modify, or
otherwise use these materials without prior written permission.

Third-party dependencies remain subject to their respective licenses.
