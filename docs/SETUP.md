# Setup Guide – CCTV Backup Monitor V4

## 1. Supabase
1. Create a Supabase project.
2. Open SQL Editor and run `supabase/schema.sql`.
3. Open Project Settings → API and copy:
   - Project URL
   - anon/public key
   - service_role key (keep private)
4. Deploy the Edge Function:
   ```bash
   supabase functions deploy ingest-scan
   ```
5. Set Edge Function secrets:
   ```bash
   supabase secrets set SUPABASE_URL="https://YOUR_PROJECT.supabase.co"
   supabase secrets set SUPABASE_SERVICE_ROLE_KEY="YOUR_SERVICE_ROLE_KEY"
   supabase secrets set SCANNER_TOKEN="MAKE_A_LONG_RANDOM_SECRET"
   ```
6. Optional Google Sheets sync secrets:
   ```bash
   supabase secrets set GOOGLE_SERVICE_ACCOUNT_JSON='{"type":"service_account",...}'
   supabase secrets set GOOGLE_SPREADSHEET_ID="YOUR_SPREADSHEET_ID"
   supabase secrets set GOOGLE_WORKSHEET="Monitoring"
   ```
   Enable Google Sheets API and Google Drive API in Google Cloud. Share the spreadsheet with the service-account email as Editor. Use a dedicated worksheet because each sync replaces its contents.

## 2. Private dashboard
1. Install Node.js LTS on the development PC.
2. In a terminal, enter the `web` folder.
3. Run:
   ```bash
   npm install
   ```
4. Copy `.env.example` to `.env.local`, then fill:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. Run locally:
   ```bash
   npm run dev
   ```
6. Create the first user in Supabase Authentication → Users (invite/create user).
7. Deploy the `web` folder to Vercel as a Vite project. Add the same two environment variables in Vercel.
8. In Supabase Authentication → URL Configuration, set the production Site URL to your Vercel URL and add it to Redirect URLs.
9. Keep public sign-up disabled in Supabase Auth settings. Admin creates/invites accounts.

## 3. Windows Scanner Agent
1. On the CCTV Windows PC, extract the project.
2. Install Python only on the build PC if you are building the EXE yourself. The target PC does not need Python.
3. In `scanner`, run `build_exe.bat` on Windows.
4. The EXE will be created at `scanner\dist\CCTVScanner.exe`.
5. Run the EXE once. It creates `config.json` beside itself (or in the user's app data directory) if missing. Edit the configuration:
   - `root_folder`: selected CCTV backup root, e.g. `D:\\Recordfile`
   - `ingest_url`: `https://YOUR_PROJECT.supabase.co/functions/v1/ingest-scan`
   - `scanner_token`: same value as Supabase `SCANNER_TOKEN`
   - `interval_minutes`: `30`
   - `google_sheets_enabled`: true/false (sync is handled by cloud function)
6. Run the EXE again. It scans immediately, then every 30 minutes.
7. For a 24/7 PC, create a Windows Task Scheduler task:
   - Trigger: At startup
   - Action: Start `CCTVScanner.exe`
   - Run whether user is logged on or not, if permitted by local policy.
   - Configure restart on failure.
   The scanner itself loops every 30 minutes; do not create a second overlapping task.

## 4. Security notes
- Dashboard uses Supabase Auth and private RLS policies.
- Scanner token is a secret. Do not share it or place it in public repositories.
- Scanner sends folder names, counts, timestamps and paths. It does not upload CCTV recordings.
- Do not expose the Supabase service-role key in frontend code.
- Use a dedicated Google Sheets worksheet for monitoring output.
- Restrict dashboard accounts to authorized staff.
