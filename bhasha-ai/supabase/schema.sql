-- BHASHA AI Supabase Schema + Strict Row Level Security
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Friend',
  preferred_language text not null default 'bn',
  theme text not null default 'dark',
  memory_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  mode text not null default 'chat',
  favorite boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.generated_images (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  prompt text not null,
  aspect_ratio text not null default '1:1',
  provider text not null,
  storage_path text,
  created_at timestamptz not null default now()
);

create table if not exists public.file_attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  chat_id uuid references public.chats(id) on delete set null,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null default 0,
  storage_path text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  feature text not null,
  model text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.chats enable row level security;
alter table public.messages enable row level security;
alter table public.memories enable row level security;
alter table public.generated_images enable row level security;
alter table public.file_attachments enable row level security;
alter table public.usage_logs enable row level security;

create policy "profiles_own" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);
create policy "chats_own" on public.chats
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "messages_own" on public.messages
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "memories_own" on public.memories
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "generated_images_own" on public.generated_images
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "file_attachments_own" on public.file_attachments
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "usage_logs_own" on public.usage_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', 'Friend'))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

insert into storage.buckets (id, name, public)
values ('bhasha-uploads', 'bhasha-uploads', false)
on conflict (id) do nothing;

create policy "uploads_own_objects" on storage.objects
  for all to authenticated
  using (bucket_id = 'bhasha-uploads' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'bhasha-uploads' and (storage.foldername(name))[1] = auth.uid()::text);
