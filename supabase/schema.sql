create extension if not exists pgcrypto;

create table if not exists public.scan_runs (
  id uuid primary key default gen_random_uuid(),
  scanner_name text not null default 'CCTV Windows Scanner',
  root_path text not null,
  started_at timestamptz not null default now(),
  completed_at timestamptz not null default now(),
  date_folder_count integer not null default 0,
  total_entries bigint not null default 0,
  total_files bigint not null default 0,
  status text not null default 'success',
  created_at timestamptz not null default now()
);

create table if not exists public.backup_dates (
  id uuid primary key default gen_random_uuid(),
  scan_run_id uuid not null references public.scan_runs(id) on delete cascade,
  backup_date date not null,
  folder_name text not null,
  folder_path text not null,
  direct_entries integer not null default 0,
  direct_folders integer not null default 0,
  recursive_files bigint not null default 0,
  latest_file_modified_at timestamptz,
  created_at timestamptz not null default now(),
  unique(scan_run_id, backup_date)
);

alter table public.scan_runs enable row level security;
alter table public.backup_dates enable row level security;

drop policy if exists "authenticated users read scan runs" on public.scan_runs;
create policy "authenticated users read scan runs"
on public.scan_runs for select to authenticated using (true);

drop policy if exists "authenticated users read backup dates" on public.backup_dates;
create policy "authenticated users read backup dates"
on public.backup_dates for select to authenticated using (true);

-- Writes are performed only by the Edge Function using the service-role key.
-- No anonymous/public access policies are created.
