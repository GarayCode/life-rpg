-- Daily counter for AI chapter suggestions: a spending guard for the suggest-chapters Edge Function.
-- Only the function (service role) touches it; RLS on with no policies keeps it closed to app users.

create table if not exists public.ai_usage (
  key text not null,      -- 'user:<uuid>', 'ip:<address>' or '*' for the global total
  day date not null,
  count integer not null default 0,
  primary key (key, day)
);
alter table public.ai_usage enable row level security;

-- Counts one suggestion for p_key and for the global total, unless either is already at its limit.
-- Returns true when the suggestion is allowed.
create or replace function public.bump_ai_usage(p_key text, p_day date, p_limit integer, p_global_limit integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  mine integer;
  total integer;
begin
  select count into mine from ai_usage where key = p_key and day = p_day for update;
  select count into total from ai_usage where key = '*' and day = p_day for update;
  if coalesce(mine, 0) >= p_limit or coalesce(total, 0) >= p_global_limit then
    return false;
  end if;
  insert into ai_usage (key, day, count) values (p_key, p_day, 1), ('*', p_day, 1)
    on conflict (key, day) do update set count = ai_usage.count + 1;
  return true;
end;
$$;

revoke all on function public.bump_ai_usage(text, date, integer, integer) from public, anon, authenticated;
grant execute on function public.bump_ai_usage(text, date, integer, integer) to service_role;
