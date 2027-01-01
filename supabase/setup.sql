-- IconContainer: statistik dan form Request di Supabase.
-- 1. Buat user admin di Authentication > Users.
-- 2. Kalau di sana ada lebih dari satu user, isi admin_email di bawah dengan email adminmu.
-- 3. Jalankan seluruh skrip ini di SQL Editor. Aman dijalankan ulang.
-- Semua nama berawalan ic_, jadi tabel aplikasi lain di proyek yang sama tidak tersentuh.

create schema if not exists ic_private;
revoke all on schema ic_private from public, anon, authenticated;

-- Hanya user ini yang menjadi admin. User lain, termasuk yang mendaftar belakangan, tidak.
create table if not exists ic_private.admins (id uuid primary key);
do $$
declare
  admin_email text := '';  -- <<< ISI DI SINI, contoh: 'nama@contoh.com'
  found_id uuid;
begin
  admin_email := lower(btrim(admin_email));
  if admin_email <> '' then
    select u.id into found_id from auth.users u where lower(u.email) = admin_email;
    if found_id is null then
      raise exception 'Email % tidak ada di Authentication > Users.', admin_email;
    end if;
    delete from ic_private.admins;
    insert into ic_private.admins values (found_id);
  elsif not exists (select 1 from ic_private.admins) then
    if (select count(*) from auth.users) <> 1 then
      raise exception 'Jumlah user bukan satu. Isi admin_email di bagian atas skrip, lalu jalankan lagi.';
    end if;
    insert into ic_private.admins select id from auth.users;
  end if;
end $$;

create or replace function ic_private.is_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from ic_private.admins where id = (select auth.uid())) $$;
grant usage on schema ic_private to authenticated;
revoke all on function ic_private.is_admin() from public;
grant execute on function ic_private.is_admin() to authenticated;

-- Penanda pengunjung: hash alamat IP dengan garam rahasia yang berganti arti tiap hari. IP tidak disimpan.
create table if not exists ic_private.salt (v text not null);
insert into ic_private.salt select gen_random_uuid()::text || gen_random_uuid()::text where not exists (select 1 from ic_private.salt);
create or replace function ic_private.visitor() returns text
language plpgsql stable security definer set search_path = '' as $$
declare h json := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json;
begin
  return left(encode(sha256(convert_to(
    (select v from ic_private.salt limit 1) || (now() at time zone 'utc')::date::text
    || coalesce(h->>'cf-connecting-ip', split_part(h->>'x-forwarded-for', ',', 1), '') || coalesce(h->>'user-agent', ''), 'utf8')), 'hex'), 24);
end $$;
revoke all on function ic_private.visitor() from public;

-- Statistik
create table if not exists public.ic_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('visit', 'view', 'download', 'zip')),
  slug text not null default '',
  visitor text not null,
  slot bigint not null,
  unique (visitor, slot, kind, slug)
);
create index if not exists ic_events_at on public.ic_events (at);
alter table public.ic_events enable row level security;
revoke all on public.ic_events from public, anon, authenticated;

-- Satu orang dihitung sekali per ikon per 8 jam, dan paling banyak 300 catatan per hari
create or replace function public.ic_track(kind text, slug text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare who text := ic_private.visitor();
begin
  if ic_track.kind is null or ic_track.kind not in ('visit', 'view', 'download', 'zip') then return; end if;
  if ic_track.kind in ('visit', 'zip') then ic_track.slug := '';
  elsif coalesce(ic_track.slug, '') !~ '^[a-z0-9-]{1,80}$' then return; end if;
  if (select count(*) from public.ic_events e where e.visitor = who) >= 300 then return; end if;
  insert into public.ic_events (kind, slug, visitor, slot)
  values (ic_track.kind, ic_track.slug, who, floor(extract(epoch from now()) / 28800))
  on conflict do nothing;
end $$;
revoke all on function public.ic_track(text, text) from public;
grant execute on function public.ic_track(text, text) to anon, authenticated;

create or replace function public.ic_stats(since timestamptz) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not ic_private.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return (select coalesce(json_agg(r), '[]') from (
    select e.kind, e.slug, count(*) as n from public.ic_events e where e.at >= ic_stats.since group by e.kind, e.slug) r);
end $$;
revoke all on function public.ic_stats(timestamptz) from public, anon;
grant execute on function public.ic_stats(timestamptz) to authenticated;

-- Permintaan ikon dan laporan gambar
create table if not exists public.ic_requests (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('request', 'report')),
  text text not null check (char_length(text) between 1 and 500),
  icon text not null default '',
  done boolean not null default false,
  visitor text not null
);
alter table public.ic_requests enable row level security;
revoke all on public.ic_requests from public, anon, authenticated;
grant select (id, at, kind, text, icon, done), update (done), delete on public.ic_requests to authenticated;
drop policy if exists "admin reads" on public.ic_requests;
drop policy if exists "admin updates" on public.ic_requests;
drop policy if exists "admin deletes" on public.ic_requests;
create policy "admin reads" on public.ic_requests for select to authenticated using ((select ic_private.is_admin()));
create policy "admin updates" on public.ic_requests for update to authenticated using ((select ic_private.is_admin())) with check ((select ic_private.is_admin()));
create policy "admin deletes" on public.ic_requests for delete to authenticated using ((select ic_private.is_admin()));

-- Paling banyak 10 pesan per orang per hari
create or replace function public.ic_send_request(kind text, message text, icon text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare who text := ic_private.visitor();
begin
  if (select count(*) from public.ic_requests r where r.visitor = who) >= 10 then
    raise exception 'too many requests' using errcode = 'P0001';
  end if;
  insert into public.ic_requests (kind, text, icon, visitor)
  values (ic_send_request.kind, btrim(ic_send_request.message), left(coalesce(ic_send_request.icon, ''), 80), who);
end $$;
revoke all on function public.ic_send_request(text, text, text) from public;
grant execute on function public.ic_send_request(text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
select 'Selesai. Admin: ' || (select u.email from auth.users u join ic_private.admins a using (id) limit 1) as hasil;
