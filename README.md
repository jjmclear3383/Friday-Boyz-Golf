# Press

Mobile-friendly golf trip app for Stableford + Skins + Nassau.

Supports:
- Multi-user via free Supabase (invite codes)
- Per-player tee + walking/riding
- Buy-in + stake split + flexible place payouts with ties
- Forest Creek North & South course data (including Creek tees)
- **Nassau**: 2-man or 4-man best ball, match play, front / back / overall with fixed dollar amounts

---

## Quick start (local only)

```bash
npm install
npm run dev
```

Open http://localhost:3000

Without Supabase, data stays in the browser only (one device).

---

## Multi-user setup (so everyone can join from their phone)

### 1. Create a free Supabase project
1. Go to https://supabase.com and sign up / log in
2. Click **New project**
3. Pick a name (e.g. friday-boyz-golf), set a database password, choose a region
4. Wait for the project to finish provisioning

### 2. Create the tables
1. In the Supabase dashboard, open **SQL Editor**
2. Click **New query**
3. Copy the entire contents of `supabase-schema.sql` from this project
4. Paste and click **Run**

### 3. Get your API keys
1. Go to **Project Settings → API**
2. Copy:
   - **Project URL**
   - **anon public** key

### 4. Add keys to the app
1. In the project folder, copy the example env file:
   ```bash
   copy .env.local.example .env.local
   ```
   (On Mac/Linux: `cp .env.local.example .env.local`)
2. Open `.env.local` and paste your URL and anon key:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://xxxxx.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
   ```
3. Restart the app (`npm run dev`)

### 5. (Recommended) Deploy so the link works for everyone
1. Push the project to GitHub (or use Vercel CLI)
2. Go to https://vercel.com → New Project → import the repo
3. Add the same two env variables in Vercel
4. Deploy
5. Share your Vercel URL with the group (e.g. https://friday-boyz-golf.vercel.app)

Players open the site → enter the **invite code** from the organizer → Sign Up (name, handicap, tee, walking/riding).

---

## How invite codes work
- When you create a trip, an invite code is generated (e.g. `K7P2QX`)
- It appears on the Trip Dashboard — tap **Copy**
- Text it in the group chat
- Friends open the app, type the code on the home screen, hit **Join**, then complete sign-up

---

## Notes
- Until Supabase is configured, the app runs in local mode (amber notice on home)
- After setup, all trips/players/scores are shared in the cloud
- No logins required — anyone with the invite code can join (fine for a buddy group)

---

## App name and home-screen app

The app name, short name, description, icon monogram, and colors are in `src/lib/branding.json`.
After changing them, run `npm run generate:branding` to regenerate the icons, favicon, and iPhone launch images.
Set `iconMonogram` to an empty string for a golf flag and ball without letters.
Keep the existing `friday-boyz-golf-*` browser storage keys so saved player data remains available.
