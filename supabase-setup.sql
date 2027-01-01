-- Run this in Supabase Dashboard -> SQL Editor for project odcmuipgodugmmewvopp

-- 1. Create registrations table
create table if not exists public.registrations (
  id uuid primary key default gen_random_uuid(),
  registration_code text not null unique,
  full_name text not null,
  address text not null,
  mobile text not null,
  dob date not null,
  photo_path text not null,
  created_at timestamptz not null default now()
);

-- Enable Row Level Security (public can submit, only project admins in Dashboard can read)
alter table public.registrations enable row level security;

drop policy if exists "Allow public registration inserts" on public.registrations;
create policy "Allow public registration inserts"
  on public.registrations
  for insert
  to anon, authenticated
  with check (true);

-- 2. Create private storage bucket for passport photos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'passport-photos',
  'passport-photos',
  false,
  104857600,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do nothing;

drop policy if exists "Allow public passport photo uploads" on storage.objects;
create policy "Allow public passport photo uploads"
  on storage.objects
  for insert
  to anon, authenticated
  with check (bucket_id = 'passport-photos');
