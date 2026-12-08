-- EnglishX50 — الدعم العلمي: support chat between paid subscribers and the admin.
-- Run in Supabase: Dashboard → SQL Editor → New query → paste → Run.
--
-- What this adds
--   1. x50_chat_messages — one row per message, tied to the student's auth id.
--   2. RLS so a student sees and writes only their own messages, and only while
--      their subscription is active (checked in the database, not the UI).
--      The admin account sees every thread and writes replies.
--   3. RPCs for read receipts and for the admin's conversation list, so the
--      client never needs broad read access to other people's rows.
--
-- Safe to re-run: every statement is idempotent.

-- ---------------------------------------------------------------------------
-- 1. Table
-- ---------------------------------------------------------------------------
create table if not exists public.x50_chat_messages (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users(id) on delete cascade,
  sender             text not null check (sender in ('student', 'admin')),
  body               text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at         timestamptz not null default now(),
  read_by_student_at timestamptz,
  read_by_admin_at   timestamptz
);

create index if not exists x50_chat_messages_user_created
  on public.x50_chat_messages using btree (user_id, created_at);

alter table public.x50_chat_messages enable row level security;

-- ---------------------------------------------------------------------------
-- 2. Who counts as a paid subscriber
--    Mirrors the client gate in src/hooks/useOnboarding.ts: a redeemed code and
--    fewer than 100 days since it was redeemed. Used inside the INSERT policy so
--    a lapsed subscription cannot post, whatever the browser sends.
-- ---------------------------------------------------------------------------
create or replace function public.x50_has_active_subscription(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.x50_students s
    where s.user_id = p_user
      and s.code is not null
      and s.code_redeemed_at is not null
      and s.code_redeemed_at + interval '100 days' > now()
  );
$$;

grant execute on function public.x50_has_active_subscription(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Policies
-- ---------------------------------------------------------------------------
drop policy if exists x50_chat_student_select on public.x50_chat_messages;
create policy x50_chat_student_select on public.x50_chat_messages
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists x50_chat_student_insert on public.x50_chat_messages;
create policy x50_chat_student_insert on public.x50_chat_messages
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and sender = 'student'
    and (
      public.x50_has_active_subscription((select auth.uid()))
      -- The admin account can use the student side too, so he can test the
      -- loop himself. It is the same address the admin panel allowlists.
      or lower(coalesce(((select auth.jwt()) ->> 'email'), '')) = 'siramrhadid@gmail.com'
    )
  );

drop policy if exists x50_chat_admin_select on public.x50_chat_messages;
create policy x50_chat_admin_select on public.x50_chat_messages
  for select to authenticated
  using (lower(coalesce(((select auth.jwt()) ->> 'email'), '')) = 'siramrhadid@gmail.com');

drop policy if exists x50_chat_admin_insert on public.x50_chat_messages;
create policy x50_chat_admin_insert on public.x50_chat_messages
  for insert to authenticated
  with check (
    lower(coalesce(((select auth.jwt()) ->> 'email'), '')) = 'siramrhadid@gmail.com'
    and sender = 'admin'
  );

-- No UPDATE or DELETE policies: message text is append-only from the client.
-- Read receipts go through the two functions below.

-- ---------------------------------------------------------------------------
-- 4. Read receipts
-- ---------------------------------------------------------------------------
-- Student side: mark the admin's replies in this account's thread as read.
create or replace function public.x50_chat_mark_read()
returns void
language sql
security definer
set search_path = public
as $$
  update public.x50_chat_messages
     set read_by_student_at = now()
   where user_id = (select auth.uid())
     and sender = 'admin'
     and read_by_student_at is null;
$$;

grant execute on function public.x50_chat_mark_read() to authenticated;

-- Admin side: mark one thread's student messages as read.
create or replace function public.x50_chat_admin_mark_read(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if lower(coalesce(((select auth.jwt()) ->> 'email'), '')) <> 'siramrhadid@gmail.com' then
    raise exception 'Admin only';
  end if;

  update public.x50_chat_messages
     set read_by_admin_at = now()
   where user_id = p_user
     and sender = 'student'
     and read_by_admin_at is null;
end;
$$;

grant execute on function public.x50_chat_admin_mark_read(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Admin conversation list
--    One row per student who has written, newest first, with their name, phone,
--    days left on their subscription and how many messages are unread.
-- ---------------------------------------------------------------------------
create or replace function public.x50_chat_threads()
returns table (
  user_id     uuid,
  name        text,
  phone       text,
  last_body   text,
  last_at     timestamptz,
  last_sender text,
  unread      integer,
  days_left   integer
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if lower(coalesce(((select auth.jwt()) ->> 'email'), '')) <> 'siramrhadid@gmail.com' then
    raise exception 'Admin only';
  end if;

  return query
  with last_msg as (
    select distinct on (m.user_id)
           m.user_id, m.body, m.created_at, m.sender
      from public.x50_chat_messages m
     order by m.user_id, m.created_at desc
  ),
  unread as (
    select m.user_id, count(*)::integer as n
      from public.x50_chat_messages m
     where m.sender = 'student'
       and m.read_by_admin_at is null
     group by m.user_id
  )
  select l.user_id,
         coalesce(s.name, u.email) as name,
         s.phone,
         l.body,
         l.created_at,
         l.sender,
         coalesce(u2.n, 0) as unread,
         case
           when s.code_redeemed_at is null then 0
           else 100 - floor(extract(epoch from (now() - s.code_redeemed_at)) / 86400)::integer
         end as days_left
    from last_msg l
    left join public.x50_students s on s.user_id = l.user_id
    left join auth.users u on u.id = l.user_id
    left join unread u2 on u2.user_id = l.user_id
   order by l.created_at desc;
end;
$$;

grant execute on function public.x50_chat_threads() to authenticated;
