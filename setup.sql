-- Primal AI database setup (run this once in Supabase > SQL Editor > New query > Run)
-- Stores each account's plan and how many prompts it used this month.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  plan text not null default 'free' check (plan in ('free', 'basic', 'pro')),
  stripe_customer_id text unique,
  stripe_subscription_id text,
  usage_month text not null default to_char(now() at time zone 'utc', 'YYYY-MM'),
  prompts_used integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Lock the table: only the Primal AI server (using the secret key) can read or change it.
alter table public.profiles enable row level security;

-- Counts prompts safely, and resets the count at the start of every month.
--   p_action = 'peek'   -> just look
--   p_action = 'use'    -> use one prompt (only if the plan still has prompts left)
--   p_action = 'refund' -> give one prompt back (used when the AI fails to answer)
create or replace function public.prompt_usage(
  p_user uuid,
  p_email text,
  p_limits jsonb,
  p_action text default 'peek'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_month text := to_char(now() at time zone 'utc', 'YYYY-MM');
  v_plan text;
  v_used integer;
  v_limit integer;
  v_allowed boolean;
begin
  insert into public.profiles (id, email)
  values (p_user, p_email)
  on conflict (id) do update set email = coalesce(excluded.email, public.profiles.email);

  select p.plan,
         case when p.usage_month = v_month then p.prompts_used else 0 end
    into v_plan, v_used
    from public.profiles p
   where p.id = p_user
     for update;

  -- A limit of -1 means unlimited.
  v_limit := coalesce((p_limits ->> v_plan)::integer, (p_limits ->> 'free')::integer, 0);
  v_allowed := v_limit < 0 or v_used < v_limit;

  if p_action = 'use' and v_allowed then
    v_used := v_used + 1;
  elsif p_action = 'refund' then
    v_used := greatest(v_used - 1, 0);
  end if;

  update public.profiles
     set usage_month = v_month,
         prompts_used = v_used,
         updated_at = now()
   where id = p_user;

  return jsonb_build_object('allowed', v_allowed, 'plan', v_plan, 'used', v_used, 'limit', v_limit);
end;
$$;

-- Only the server may run the counter or touch the table.
revoke all on function public.prompt_usage(uuid, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.prompt_usage(uuid, text, jsonb, text) to service_role;
revoke all on table public.profiles from anon, authenticated;
grant select, insert, update on table public.profiles to service_role;
