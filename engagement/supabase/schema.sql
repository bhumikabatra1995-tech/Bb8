-- Caption This: database setup for Supabase.
-- Paste the whole file into Supabase > SQL Editor and press Run. Nothing to edit.
-- The result at the bottom of the screen is your HOST CODE.
-- Safe to run again: it keeps your captions and your code. It can share a
-- project with the family app; every name here starts with caption_.
--
-- The tables are closed to phones. Phones can only call the functions below, so
-- a guest can't read other people's captions, and the host list has no names
-- until a caption is picked.

create table if not exists public.caption_settings (
  only_row boolean primary key default true check (only_row),
  code text not null,
  total integer not null default 5 check (total between 1 and 60),
  closed integer[] not null default '{}'
);
create table if not exists public.caption_guests (
  id uuid primary key default gen_random_uuid(),
  device uuid not null unique,
  name text not null,
  joined_at timestamptz not null default now()
);
create unique index if not exists caption_guests_name on public.caption_guests (lower(name));
create table if not exists public.caption_entries (
  id uuid primary key default gen_random_uuid(),
  guest uuid not null references public.caption_guests(id) on delete cascade,
  n integer not null,
  body text not null,
  hidden boolean not null default false,
  picked boolean not null default false,
  created_at timestamptz not null default now(),
  unique (guest, n)
);

alter table public.caption_settings enable row level security;
alter table public.caption_guests enable row level security;
alter table public.caption_entries enable row level security;
revoke all on public.caption_settings, public.caption_guests, public.caption_entries from public, anon, authenticated;

-- A random six-character code, without look-alikes such as 0 and O.
insert into public.caption_settings (code)
select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + (get_byte(decode(replace(gen_random_uuid()::text, '-', ''), 'hex'), 0) % 31), 1), '')
from generate_series(1, 6)
on conflict do nothing;

create or replace function public.caption_check(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.caption_settings where upper(code) = upper(btrim(coalesce(p_code, '')))) then
    perform pg_sleep(0.5); -- slows down guessing
    raise exception 'bad_code';
  end if;
end $$;

-- ---------- guests ----------

create or replace function public.caption_join(p_device uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare v text := left(regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'), 30);
begin
  if v = '' then raise exception 'no_name'; end if;
  insert into public.caption_guests (device, name) values (p_device, v)
  on conflict (device) do update set name = excluded.name;
exception when unique_violation then
  raise exception 'name_taken';
end $$;

create or replace function public.caption_me(p_device uuid) returns json
language sql security definer set search_path = '' as $$
  select json_build_object(
    'name', (select name from public.caption_guests where device = p_device),
    'pictures', (select json_agg(json_build_object('n', i, 'open', not (i = any (s.closed))) order by i)
                 from generate_series(1, s.total) i),
    'mine', coalesce((select json_agg(json_build_object('n', e.n, 'text', e.body, 'picked', e.picked) order by e.n)
                      from public.caption_entries e join public.caption_guests g on g.id = e.guest
                      where g.device = p_device), '[]'::json))
  from public.caption_settings s
$$;

create or replace function public.caption_submit(p_device uuid, p_n integer, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_guest uuid := (select id from public.caption_guests where device = p_device);
  v text := left(btrim(coalesce(p_text, '')), 140);
begin
  if v_guest is null then raise exception 'not_joined'; end if;
  if v = '' then raise exception 'empty'; end if;
  if not exists (select 1 from public.caption_settings where p_n between 1 and total and not (p_n = any (closed))) then
    raise exception 'closed';
  end if;
  insert into public.caption_entries as e (guest, n, body) values (v_guest, p_n, v)
  on conflict (guest, n) do update set body = excluded.body where not e.picked;
  if not found then raise exception 'closed'; end if;
end $$;

-- ---------- hosts ----------

create or replace function public.caption_host(p_code text) returns json
language plpgsql security definer set search_path = '' as $$
begin
  perform public.caption_check(p_code);
  return (select json_build_object(
    'pictures', (select json_agg(json_build_object('n', i, 'open', not (i = any (s.closed))) order by i)
                 from generate_series(1, s.total) i),
    'captions', coalesce((select json_agg(json_build_object('id', e.id, 'n', e.n, 'text', e.body, 'hidden', e.hidden,
                   'picked', e.picked, 'by', case when e.picked then g.name end) order by e.created_at, e.id)
                 from public.caption_entries e join public.caption_guests g on g.id = e.guest), '[]'::json),
    'scores', coalesce((select json_agg(json_build_object('name', t.name, 'points', t.points) order by t.points desc, t.name)
                 from (select g.name, count(*) as points from public.caption_entries e
                       join public.caption_guests g on g.id = e.guest where e.picked group by g.id, g.name) t), '[]'::json),
    'guests', (select count(*) from public.caption_guests),
    'senders', (select count(distinct guest) from public.caption_entries))
  from public.caption_settings s);
end $$;

create or replace function public.caption_pick(p_code text, p_id uuid, p_on boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  perform public.caption_check(p_code);
  update public.caption_entries e set picked = p_on from public.caption_guests g
  where e.id = p_id and g.id = e.guest returning g.name into v_name;
  if v_name is null then raise exception 'gone'; end if;
  return case when p_on then v_name end;
end $$;

create or replace function public.caption_hide(p_code text, p_id uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.caption_check(p_code);
  update public.caption_entries set hidden = p_on where id = p_id;
end $$;

create or replace function public.caption_open(p_code text, p_n integer, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.caption_check(p_code);
  update public.caption_settings
  set closed = case when p_on then array_remove(closed, p_n) else array_append(array_remove(closed, p_n), p_n) end
  where only_row;
end $$;

create or replace function public.caption_total(p_code text, p_total integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.caption_check(p_code);
  update public.caption_settings set total = greatest(1, least(60, p_total)) where only_row;
end $$;

create or replace function public.caption_new_code(p_code text, p_new text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.caption_check(p_code);
  if length(btrim(coalesce(p_new, ''))) < 4 then raise exception 'short_code'; end if;
  update public.caption_settings set code = btrim(p_new) where only_row;
end $$;

create or replace function public.caption_clear(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.caption_check(p_code);
  delete from public.caption_guests where true;
  update public.caption_settings set closed = '{}' where only_row;
end $$;

revoke all on function public.caption_check(text) from public, anon, authenticated;
grant execute on function
  public.caption_join(uuid, text), public.caption_me(uuid), public.caption_submit(uuid, integer, text),
  public.caption_host(text), public.caption_pick(text, uuid, boolean), public.caption_hide(text, uuid, boolean),
  public.caption_open(text, integer, boolean), public.caption_total(text, integer),
  public.caption_new_code(text, text), public.caption_clear(text)
to anon, authenticated;

notify pgrst, 'reload schema';
select code as "YOUR HOST CODE" from public.caption_settings;
