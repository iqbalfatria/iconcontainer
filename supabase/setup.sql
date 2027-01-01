-- IconContainer: statistik dan form Request di Supabase.
-- Urutan: buat dulu SATU user di Authentication > Users (ini akun adminmu), baru jalankan skrip ini
-- di SQL Editor. Aman dijalankan ulang.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Admin adalah satu-satunya user saat skrip ini pertama dijalankan.
-- Orang yang mendaftar belakangan tidak otomatis menjadi admin.
create table if not exists private.admins (id uuid primary key);
do $$
begin
  if not exists (select 1 from private.admins) then
    if (select count(*) from auth.users) <> 1 then
      raise exception 'Buat tepat satu user di Authentication > Users, lalu jalankan skrip ini lagi.';
    end if;
    insert into private.admins select id from auth.users;
  end if;
end $$;

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from private.admins where id = (select auth.uid())) $$;
grant usage on schema private to authenticated;
revoke all on function private.is_admin() from public;
grant execute on function private.is_admin() to authenticated;

-- Penanda pengunjung: hash alamat IP dengan garam rahasia yang berganti arti tiap hari. IP tidak disimpan.
create table if not exists private.salt (v text not null);
insert into private.salt select gen_random_uuid()::text || gen_random_uuid()::text where not exists (select 1 from private.salt);
create or replace function private.visitor() returns text
language plpgsql stable security definer set search_path = '' as $$
declare h json := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json;
begin
  return left(encode(sha256(convert_to(
    (select v from private.salt limit 1) || (now() at time zone 'utc')::date::text
    || coalesce(h->>'cf-connecting-ip', split_part(h->>'x-forwarded-for', ',', 1), '') || coalesce(h->>'user-agent', ''), 'utf8')), 'hex'), 24);
end $$;
revoke all on function private.visitor() from public;

-- Statistik
create table if not exists public.events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('visit', 'view', 'download', 'zip')),
  slug text not null default '',
  visitor text not null,
  slot bigint not null,
  unique (visitor, slot, kind, slug)
);
create index if not exists events_at on public.events (at);
alter table public.events enable row level security;
revoke all on public.events from public, anon, authenticated;

-- Satu orang dihitung sekali per ikon per 8 jam, dan paling banyak 300 catatan per hari
create or replace function public.track(kind text, slug text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare who text := private.visitor();
begin
  if track.kind is null or track.kind not in ('visit', 'view', 'download', 'zip') then return; end if;
  if track.kind in ('visit', 'zip') then track.slug := '';
  elsif coalesce(track.slug, '') !~ '^[a-z0-9-]{1,80}$' then return; end if;
  if (select count(*) from public.events e where e.visitor = who) >= 300 then return; end if;
  insert into public.events (kind, slug, visitor, slot)
  values (track.kind, track.slug, who, floor(extract(epoch from now()) / 28800))
  on conflict do nothing;
end $$;
revoke all on function public.track(text, text) from public;
grant execute on function public.track(text, text) to anon, authenticated;

create or replace function public.stats(since timestamptz) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return (select coalesce(json_agg(r), '[]') from (
    select e.kind, e.slug, count(*) as n from public.events e where e.at >= stats.since group by e.kind, e.slug) r);
end $$;
revoke all on function public.stats(timestamptz) from public, anon;
grant execute on function public.stats(timestamptz) to authenticated;

-- Permintaan ikon dan laporan gambar
create table if not exists public.requests (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('request', 'report')),
  text text not null check (char_length(text) between 1 and 500),
  icon text not null default '',
  done boolean not null default false,
  visitor text not null
);
alter table public.requests enable row level security;
revoke all on public.requests from public, anon, authenticated;
grant select (id, at, kind, text, icon, done), update (done), delete on public.requests to authenticated;
drop policy if exists "admin reads" on public.requests;
drop policy if exists "admin updates" on public.requests;
drop policy if exists "admin deletes" on public.requests;
create policy "admin reads" on public.requests for select to authenticated using ((select private.is_admin()));
create policy "admin updates" on public.requests for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "admin deletes" on public.requests for delete to authenticated using ((select private.is_admin()));

-- Paling banyak 10 pesan per orang per hari
create or replace function public.send_request(kind text, message text, icon text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare who text := private.visitor();
begin
  if (select count(*) from public.requests r where r.visitor = who) >= 10 then
    raise exception 'too many requests' using errcode = 'P0001';
  end if;
  insert into public.requests (kind, text, icon, visitor)
  values (send_request.kind, btrim(send_request.message), left(coalesce(send_request.icon, ''), 80), who);
end $$;
revoke all on function public.send_request(text, text, text) from public;
grant execute on function public.send_request(text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
select 'Selesai. Admin: ' || (select u.email from auth.users u join private.admins a using (id) limit 1) as hasil;
