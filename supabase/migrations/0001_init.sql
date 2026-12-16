-- AI English Teacher - initial schema
-- Run with: supabase db push   (or paste into the Supabase SQL editor)

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Learner',
  level text not null default 'A2' check (level in ('A1','A2','B1','B2','C1','C2')),
  correction_mode text not null default 'normal' check (correction_mode in ('gentle','normal','intensive')),
  native_language text not null default 'ar',
  daily_goal_minutes integer not null default 30,
  goals text[] not null default '{}',
  voice text not null default 'marin',
  speaking_rate numeric(3,2) not null default 1.00,
  scenarios text[] not null default '{}',
  onboarded boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles_select_own" on public.profiles for select using (auth.uid() = id);
create policy "profiles_insert_own" on public.profiles for insert with check (auth.uid() = id);
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', 'Learner'))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- conversations
-- ---------------------------------------------------------------------------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Conversation',
  scenario text not null default 'everyday',
  level text not null default 'A2',
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  message_count integer not null default 0,
  duration_seconds integer not null default 0,
  mistakes integer not null default 0,
  new_words integer not null default 0
);

create index if not exists conversations_user_started_idx on public.conversations (user_id, started_at desc);
alter table public.conversations enable row level security;

create policy "conversations_own" on public.conversations for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- transcript_messages
-- ---------------------------------------------------------------------------
create table if not exists public.transcript_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user','assistant','system')),
  text text not null,
  translation_ar text,
  corrections jsonb not null default '[]'::jsonb,
  scenario text,
  created_at timestamptz not null default now()
);

create index if not exists transcript_messages_conversation_idx on public.transcript_messages (conversation_id, created_at);
alter table public.transcript_messages enable row level security;

create policy "transcript_own" on public.transcript_messages for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- vocabulary
-- ---------------------------------------------------------------------------
create table if not exists public.vocabulary (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  word text not null,
  arabic text not null default '',
  pronunciation text not null default '',
  definition text not null default '',
  example text not null default '',
  synonyms text[] not null default '{}',
  usage text not null default '',
  level text not null default 'B1',
  ease numeric(4,2) not null default 2.50,
  interval_days integer not null default 0,
  repetitions integer not null default 0,
  due_at timestamptz not null default now(),
  last_review_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, word)
);

create index if not exists vocabulary_due_idx on public.vocabulary (user_id, due_at);
alter table public.vocabulary enable row level security;

create policy "vocabulary_own" on public.vocabulary for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- progress_snapshots
-- ---------------------------------------------------------------------------
create table if not exists public.progress_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  practice_minutes integer not null default 0,
  words_learned integer not null default 0,
  mistakes_corrected integer not null default 0,
  messages_spoken integer not null default 0,
  pronunciation_score integer not null default 0,
  unique (user_id, date)
);

alter table public.progress_snapshots enable row level security;

create policy "progress_own" on public.progress_snapshots for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- usage_records (also used for rate limiting)
-- ---------------------------------------------------------------------------
create table if not exists public.usage_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  voice_sessions integer not null default 0,
  text_requests integer not null default 0,
  audio_minutes numeric(8,2) not null default 0,
  estimated_cost_usd numeric(10,4) not null default 0,
  unique (user_id, date)
);

alter table public.usage_records enable row level security;

create policy "usage_own" on public.usage_records for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- admin_settings (service role only - no policies are created on purpose)
-- ---------------------------------------------------------------------------
create table if not exists public.admin_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.admin_settings enable row level security;
