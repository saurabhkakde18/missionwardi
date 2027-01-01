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
  payment_screenshot_path text not null,
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  created_at timestamptz not null default now()
);

-- If the table already existed from an earlier run, ensure columns exist
alter table public.registrations
  add column if not exists payment_screenshot_path text;

alter table public.registrations
  add column if not exists status text not null default 'pending';

-- Enable Row Level Security
alter table public.registrations enable row level security;

-- Public candidates can submit new registrations
drop policy if exists "Allow public registration inserts" on public.registrations;
create policy "Allow public registration inserts"
  on public.registrations
  for insert
  to anon, authenticated
  with check (true);

-- Signed-in Admin users can read, update status, and delete registrations
drop policy if exists "Allow authenticated admin select" on public.registrations;
create policy "Allow authenticated admin select"
  on public.registrations
  for select
  to authenticated
  using (true);

drop policy if exists "Allow authenticated admin update" on public.registrations;
create policy "Allow authenticated admin update"
  on public.registrations
  for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Allow authenticated admin delete" on public.registrations;
create policy "Allow authenticated admin delete"
  on public.registrations
  for delete
  to authenticated
  using (true);

-- 2. Create private storage buckets for passport photos and ₹150 payment screenshots
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'passport-photos',
    'passport-photos',
    false,
    104857600,
    array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  ),
  (
    'payment-screenshots',
    'payment-screenshots',
    false,
    104857600,
    array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  )
on conflict (id) do nothing;

-- Public candidates can upload images
drop policy if exists "Allow public passport photo uploads" on storage.objects;
create policy "Allow public passport photo uploads"
  on storage.objects
  for insert
  to anon, authenticated
  with check (bucket_id = 'passport-photos');

drop policy if exists "Allow public payment screenshot uploads" on storage.objects;
create policy "Allow public payment screenshot uploads"
  on storage.objects
  for insert
  to anon, authenticated
  with check (bucket_id = 'payment-screenshots');

-- Signed-in Admin users can view (signed URLs) and delete uploaded images
drop policy if exists "Allow authenticated admin storage select" on storage.objects;
create policy "Allow authenticated admin storage select"
  on storage.objects
  for select
  to authenticated
  using (bucket_id in ('passport-photos', 'payment-screenshots'));

drop policy if exists "Allow authenticated admin storage delete" on storage.objects;
create policy "Allow authenticated admin storage delete"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id in ('passport-photos', 'payment-screenshots'));
