# Last Standing State

Daily Indian State & Union Territory elimination game inspired by `lastcountry.pages.dev`, built with **Next.js (Static Export)**, **Cloudflare Pages + Pages Functions (`*.pages.dev`)**, **D3.js + TopoJSON**, and **Supabase (PostgreSQL + RLS + `pg_cron`)**.

## Features

- **All 36 Indian States & Union Territories**: Interactive D3 Mercator SVG map with zoom/pan/reset controls, circular tap targets for compact UTs (`CH`, `DL`, `DH`, `PY`, `LD`), hover breakdowns, and searchable combobox.
- **Daily Secret Ballot & Prediction Streak**:
  - Cast **1 secret vote** per UTC day (with an optional moderated vote reason up to 140 chars).
  - Lock **1 daily guess** predicting which state gets eliminated at `00:00 UTC` to build a streak.
- **Live Feeds & Midnight Reveal**:
  - Real-time anonymized vote stream (`someone from Maharashtra voted out ...`).
  - Floating `"Why people voted"` pill and slide-over drawer with profanity/URL filtering.
  - Automated `00:00 UTC` reveal modal with eliminated state silhouette, Top-5 progress bars, voter origin breakdowns, and Graveyard history.
- **Dark & Light Themes**: Pre-paint theme initialization with dark and neo-brutalist warm paper light modes.

## Project Setup

1. Copy `.env.example` to `.dev.vars` (for local Cloudflare Pages Functions) and `.env.local` (for client build vars):
   - `NEXT_PUBLIC_TURNSTILE_SITE_KEY`
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `TURNSTILE_SECRET_KEY`
   - `IP_HASH_SALT`
2. Apply migrations in `supabase/migrations/` (`001` through `004`) to your Supabase project.
3. Build and run locally with Wrangler:
   ```bash
   npm run pages:dev
   ```
4. Deploy to Cloudflare Pages (`*.pages.dev`):
   ```bash
   npm run pages:deploy
   ```
   Remember to add `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `TURNSTILE_SECRET_KEY`, and `IP_HASH_SALT` in Cloudflare Pages project settings (`wrangler pages secret put ...`).
