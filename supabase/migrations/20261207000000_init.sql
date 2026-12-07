-- Life RPG: initial schema. Every table is private to its owner through Row Level Security.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  goals jsonb not null default '{}'::jsonb,       -- health goals, budgets, targets (engine defaults when empty)
  total_xp integer not null default 0 check (total_xp >= 0),
  created_at timestamptz not null default now()
);

-- One row per day per user: aggregates only, never raw samples.
create table public.health_days (
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  steps integer,
  active_minutes integer,
  sleep_hours numeric(4, 2),
  bedtime_minutes integer,
  resting_hr numeric(5, 1),
  weight_kg numeric(5, 2),
  water_ml integer,
  alcohol_drinks numeric(4, 1),
  source text not null default 'manual' check (source in ('manual', 'healthkit', 'health_connect', 'other')),
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

-- Daily money snapshot (from Plaid or manual accounts).
create table public.money_snapshots (
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  income_30 numeric(12, 2),
  spending_30 numeric(12, 2),
  liquid_cash numeric(12, 2),
  avg_monthly_spending numeric(12, 2),
  monthly_debt_payments numeric(12, 2),
  credit_utilization numeric(4, 3),
  budgets_kept integer,
  budgets_total integer,
  net_worth numeric(14, 2),
  source text not null default 'manual' check (source in ('manual', 'plaid', 'csv')),
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

create table public.skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  xp integer not null default 0 check (xp >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table public.practice_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  skill_id uuid not null references public.skills (id) on delete cascade,
  date date not null,
  minutes integer not null check (minutes > 0),
  xp_awarded integer not null,
  source text not null default 'manual' check (source in ('manual', 'github', 'strava', 'timer')),
  note text,
  created_at timestamptz not null default now()
);

create table public.missions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  tier text not null check (tier in ('hustle', 'job', 'heist', 'story')),
  stat text not null check (stat in ('health', 'money', 'skills', 'reputation')),
  title text not null,
  xp integer not null,
  accepted_at timestamptz not null default now(),
  due_at timestamptz not null,
  completed_at timestamptz,
  status text not null default 'active' check (status in ('active', 'completed', 'failed', 'abandoned'))
);

-- Reputation inputs logged by hand: time with people, endorsements, work wins, volunteering.
create table public.reputation_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  kind text not null check (kind in ('crew_time', 'endorsement', 'work_win', 'volunteering')),
  hours numeric(5, 2),
  note text,
  created_at timestamptz not null default now()
);

create table public.heat_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  type text not null check (type in ('missedBill', 'overdraft', 'budgetBlowout', 'brokenCommitment', 'shortSleepStreak')),
  created_at timestamptz not null default now()
);

-- Nightly results, so the HUD and history charts read one row.
create table public.stat_snapshots (
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  health smallint,
  money smallint,
  skills smallint,
  reputation smallint,
  heat smallint not null default 0,
  breakdown jsonb not null default '{}'::jsonb,   -- sub-scores, for the "why did this move" view
  primary key (user_id, date)
);

create index on public.practice_sessions (user_id, date);
create index on public.missions (user_id, status);
create index on public.reputation_events (user_id, date);
create index on public.heat_events (user_id, date);

-- Row Level Security: owners only.
do $$
declare t text;
begin
  foreach t in array array['health_days', 'money_snapshots', 'skills', 'practice_sessions', 'missions',
                           'reputation_events', 'heat_events', 'stat_snapshots']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "owner can do everything" on public.%I for all to authenticated
                    using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

alter table public.profiles enable row level security;
create policy "owner can read and update profile" on public.profiles for all to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Create a profile when someone signs up.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
