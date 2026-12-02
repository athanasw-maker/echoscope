# Echoscope

Echoscope analyzes contact communication percentages from uploaded contact and SMS/call CSV or vCard (`.vcf`) files, identifies inactive contacts by a configurable threshold (`7`, `14`, `21`, or `30` days), moves inactive entries into a PIN-protected encrypted **Cache**, exports your cleaned active contacts as `.vcf`, and supports delayed memory-clue recovery (**DB Recovery**).

## Real Browser Capabilities & Limits

- **No direct phone access:** A web browser cannot read SMS messages, read call logs, or delete contacts directly from an iPhone or Android device.
- **CSV / vCard workflow:** SMS and call counts (`SMSCount`, `CallCount`, `DaysAgo`) come from your uploaded CSV (`Name, Phone, SMSCount, CallCount, DaysAgo`) or `.vcf` file.
- **Active list pruning & `.vcf` export:** Moving inactive contacts to Cache removes them from your Echoscope active list. After pruning, click **Download active contacts (.vcf)** on the Dashboard and re-import the updated file on your phone.
- **Cache storage model:** Cache entries are encrypted at rest on the server (`AES-256-GCM`) and protected by your 4–8 digit Cache PIN. Because encryption uses the server's `SESSION_SECRET`, server administrators who control `.env` and `.data/` should be considered trusted with server-side recovery capabilities.

## Setup Instructions

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
3. Generate a strong `SESSION_SECRET` (at least 32 bytes hex):
   ```bash
   openssl rand -hex 32
   ```
   Paste the output into `SESSION_SECRET="..."` in `.env`.
   > **Important:** Do **not** change `SESSION_SECRET` after users have saved contacts in Cache; otherwise previously encrypted Cache entries cannot be decrypted.
4. Start the development server:
   ```bash
   npm run dev
   ```
5. Open `http://localhost:3000` in your browser.

For production builds:
```bash
npm run build
npm start
```

## Environment Variables

- `APP_URL`: Public base URL of the app (e.g., `http://localhost:3000` locally or `https://echoscope-hazel.vercel.app` in production). Used for OAuth callbacks and postMessage origin targeting.
- `SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY`: **Required on Vercel / serverless hosting.** Found in Supabase **Project Settings -> API**. Keep `SUPABASE_SERVICE_ROLE_KEY` strictly server-side (never prefix with `VITE_`). When unset locally, Echoscope automatically uses SQLite in `.data/echoscope.db`.
- `SESSION_SECRET`: Long random secret (`>= 32` chars) used to derive the AES-256-GCM key for encrypting Cache entries at rest and signing OAuth state. **Must remain constant once Cache data exists.**
- `DEVELOPER_WAIT_HOURS`: Wait window in hours (`1` to `72`, default `6`) before a submitted DB Recovery request unlocks. Set `DEVELOPER_WAIT_HOURS=1` for faster testing.
- `DEVELOPER_SECRET`: Server-only secret required in the `x-developer-secret` header to query `/api/internal/db`. Never exposed to the frontend.
- `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET`: **Optional** OAuth 2.0 credentials for "Register / Sign in with Google Account". Standard email + password registration and sign-in work completely without Google Sign-In configured.
- `GEMINI_API_KEY`: Standard environment placeholder (optional unless Gemini server routes are added).

## Deploying on Vercel + Supabase

1. Create a project in [Supabase](https://supabase.com/), open **SQL Editor -> New Query**, paste the contents of `supabase/schema.sql`, and click **Run** (this creates all tables with Row Level Security enabled).
2. In Supabase **Project Settings -> API**, copy your **Project URL** (`SUPABASE_URL`) and **service_role secret** (`SUPABASE_SERVICE_ROLE_KEY`).
3. In Vercel **Project Settings -> Environment Variables**, add:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SESSION_SECRET` (generate with `openssl rand -hex 32`)
   - `APP_URL` (e.g., `https://echoscope-hazel.vercel.app`)
   - `DEVELOPER_WAIT_HOURS=6`
4. Push to GitHub and redeploy on Vercel. `vercel.json` routes `/api/*` and `/auth/google/callback` to `api/index.ts`.

## Project structure

```
server.ts                 Local Node dev/prod entrypoint mounting src/server/app.ts + Vite
api/index.ts              Vercel serverless API entrypoint
vercel.json               Vercel build and API rewrite configuration
supabase/schema.sql       PostgreSQL schema + RLS setup for Supabase SQL Editor
src/server/app.ts         Express API routes, auth cookies, AES-256-GCM Cache encryption
src/db/schema.sql         Relational SQLite schema for local development
src/db/database.ts        Parameterized SQLite data layer & automatic legacy JSON migration
src/db/supabase.ts        Supabase PostgREST data layer (server-side HTTPS fetch)
src/db/provider.ts        Selects Supabase in production or SQLite locally
src/lib/types.ts          Shared types (server and browser)
src/lib/analyzer.ts       CSV/VCF parsing, shares, inactivity, prune, export, recovery clue matching
src/lib/seed.ts           Empty database factory
src/lib/api.ts            Shared fetch helper (cookie + X-Requested-With header + error messages)
src/App.tsx               Shell, navigation, session handling
src/components/           AuthScreen, AnalysisView, PhonebookView, CacheView, DbRecoveryView, UploadContactsModal, TopBar, WorkspaceBar
examples/test.csv         Sample data for a first test
```

## Quick test (5 minutes)

1. `npm run dev`, open http://localhost:3000, register (tick the consent box).
2. Create your Cache PIN (4–8 digits).
3. Go to Analysis and upload `examples/test.csv` (**Upload Contacts & SMS**). You should see 5 active contacts and, with the 14-day threshold, 3 inactive (`Juma`, `Rafiki Zamani`, `Mteja Zamani`). At 21 and 30 days: 2 inactive.
4. Click **Move Inactive to Cache (3)**. Active contacts become 2, and **Download active contacts (.vcf)** appears.
5. Open **Cache**, lock it, unlock it with your PIN, and restore one contact.
6. **DB Recovery**: set `DEVELOPER_WAIT_HOURS=1` in `.env` to test faster. After the wait, search by part of the saved name (3+ characters) or the last 3+ digits.

## Security notes

- Passwords and PINs are hashed (`scrypt`). Cache entries are encrypted at rest (`AES-256-GCM`).
- PIN attempts are limited per account (5 failed attempts per 15 minutes for unlock, PIN change, and recovery search), and only failed attempts count.
- Recovery search needs at least 3 characters and returns at most 5 results.
- `.data/` holds all user data and the generated secret. Never commit it. Back it up.
- Use HTTPS in production and set `APP_URL` to your public address.
