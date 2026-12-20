# CCTV Backup Monitor V4 – Cloud Edition

Starter project for:
- Private browser dashboard (React + Vite + Supabase Auth)
- Windows scanner agent (Python source; package as EXE with PyInstaller)
- Supabase database + Edge Function API
- Google Sheets synchronization from the cloud

## Important architecture
The cloud cannot browse the Windows PC's local disk directly. The Windows Scanner Agent runs on the PC that stores CCTV backups, scans the selected root folder every 30 minutes, and sends only summary metadata to the cloud over HTTPS. It does not upload CCTV video files and does not modify/delete source files.

## Project structure
- `web/` – browser dashboard
- `supabase/schema.sql` – database tables and row-level security
- `supabase/functions/ingest-scan/` – authenticated scanner ingestion endpoint
- `scanner/` – Windows scanner agent
- `docs/SETUP.md` – setup and deployment guide

## Deployment prerequisites
Create accounts/projects in Supabase and Vercel. You must supply your own project URL, anon key, service role key, scanner token, and Google service-account credentials. Do not publish these secrets or commit them to a public repository.

## Quick start
1. Follow `docs/SETUP.md` to create Supabase tables and deploy the Edge Function.
2. Configure Edge Function secrets.
3. Deploy `web/` to Vercel and set its environment variables.
4. On the CCTV Windows PC, install the scanner as an EXE using `scanner/build_exe.bat`.
5. Configure the scanner with the root folder, Supabase Function URL, and scanner token.
6. Sign in to the private dashboard.

## Scan logic
The scanner examines only immediate subfolders of the selected root. A date folder is accepted only if its name is exactly `YYYYMMDD` and is a valid calendar date. For each date folder it records:
- direct entries (files + folders)
- direct child folders
- recursive file count
- latest file modification time
- folder path

No camera IP folder names are required.

## Google Sheets
The Edge Function can write each latest scan snapshot to a dedicated worksheet. It clears and rewrites that worksheet, so create a dedicated tab named `Monitoring` (or configure another dedicated tab). Google service-account JSON is stored only as a Supabase secret, never in the browser or scanner.

## Current status
This is a deployable starter source project, not an already-hosted cloud service. The EXE must be built on Windows. Cloud deployment requires your own Supabase/Vercel/Google credentials.
