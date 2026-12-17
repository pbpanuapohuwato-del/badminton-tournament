-- Analitik Pengunjung Berita & Pengumuman Pengkab PBSI Pohuwato:
-- Mencatat event 'open' (dibuka), 'read' (dibaca sampai selesai), dan 'share' (dibagikan per kanal medsos)
-- secara aman (tanpa data pribadi) + counter agregat cepat pada pengkab_announcements.

-- 1. Tambah kolom ringkasan counter pada pengkab_announcements (untuk tampilan cepat publik & daftar)
alter table public.pengkab_announcements
  add column if not exists views_count integer not null default 0,
  add column if not exists reads_count integer not null default 0,
  add column if not exists shares_count integer not null default 0;

-- 2. Tabel log event analitik berita
create table if not exists public.announcement_events (
  id uuid primary key default gen_random_uuid(),
  announcement_id uuid not null references public.pengkab_announcements (id) on delete cascade,
  event_type text not null,
  channel text,
  visitor_id text,
  created_at timestamptz not null default now(),
  constraint announcement_events_type_check check (event_type in ('open', 'read', 'share')),
  constraint announcement_events_channel_check check (
    channel is null or channel in (
      'web', 'modal', 'whatsapp', 'instagram', 'facebook', 'telegram', 'x', 'copy_link', 'native_share'
    )
  )
);

create index if not exists idx_ann_events_ann_type_time
  on public.announcement_events (announcement_id, event_type, created_at desc);

create index if not exists idx_ann_events_time
  on public.announcement_events (created_at desc);

alter table public.announcement_events enable row level security;

-- Hanya Super Admin yang bisa membaca log mentah analitik berita
drop policy if exists ann_events_super_admin_select on public.announcement_events;
create policy ann_events_super_admin_select on public.announcement_events
  for select using (public.is_super_admin());

-- 3. RPC aman untuk mencatat event pengunjung (boleh dipanggil anon & authenticated)
create or replace function public.track_announcement_event(
  p_announcement_id uuid,
  p_event_type text,
  p_channel text default null,
  p_visitor_id text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clean_channel text;
  v_clean_visitor text;
  v_exists boolean;
begin
  if p_event_type not in ('open', 'read', 'share') then
    return false;
  end if;

  select exists (
    select 1 from public.pengkab_announcements
    where id = p_announcement_id and is_published = true
  ) into v_exists;

  if not v_exists then
    return false;
  end if;

  v_clean_channel := case
    when p_channel in ('web', 'modal', 'whatsapp', 'instagram', 'facebook', 'telegram', 'x', 'copy_link', 'native_share')
      then p_channel
    else null
  end;

  v_clean_visitor := left(nullif(trim(coalesce(p_visitor_id, '')), ''), 64);

  -- Anti-spam ringan: cegah duplikat open/read dari visitor_id yang sama dalam 2 menit terakhir
  if p_event_type in ('open', 'read') and v_clean_visitor is not null then
    if exists (
      select 1
      from public.announcement_events e
      where e.announcement_id = p_announcement_id
        and e.event_type = p_event_type
        and e.visitor_id = v_clean_visitor
        and e.created_at > now() - interval '2 minutes'
    ) then
      return false;
    end if;
  end if;

  insert into public.announcement_events (announcement_id, event_type, channel, visitor_id)
  values (p_announcement_id, p_event_type, v_clean_channel, v_clean_visitor);

  if p_event_type = 'open' then
    update public.pengkab_announcements
    set views_count = views_count + 1
    where id = p_announcement_id;
  elsif p_event_type = 'read' then
    update public.pengkab_announcements
    set reads_count = reads_count + 1
    where id = p_announcement_id;
  elsif p_event_type = 'share' then
    update public.pengkab_announcements
    set shares_count = shares_count + 1
    where id = p_announcement_id;
  end if;

  return true;
end;
$$;

grant execute on function public.track_announcement_event(uuid, text, text, text) to anon, authenticated;

-- 4. RPC agregasi grafik & statistik berita khusus Super Admin
create or replace function public.admin_get_news_analytics(
  p_days integer default 14,
  p_announcement_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_days integer;
  v_since timestamptz;
  v_summary jsonb;
  v_daily jsonb;
  v_channels jsonb;
  v_per_article jsonb;
begin
  if not public.is_super_admin() then
    raise exception 'Hanya Admin Pengkab (Super Admin) yang dapat mengakses statistik berita.';
  end if;

  v_days := greatest(1, least(coalesce(p_days, 14), 365));
  v_since := (date_trunc('day', now() at time zone 'Asia/Makassar') - ((v_days - 1) || ' days')::interval) at time zone 'Asia/Makassar';

  -- Ringkasan KPI dalam rentang waktu
  select jsonb_build_object(
    'total_opens', coalesce(count(*) filter (where e.event_type = 'open'), 0),
    'total_reads', coalesce(count(*) filter (where e.event_type = 'read'), 0),
    'total_shares', coalesce(count(*) filter (where e.event_type = 'share'), 0),
    'unique_visitors', coalesce(count(distinct e.visitor_id) filter (where e.visitor_id is not null), 0)
  )
  into v_summary
  from public.announcement_events e
  where e.created_at >= v_since
    and (p_announcement_id is null or e.announcement_id = p_announcement_id);

  -- Tren harian (zona waktu WITA / Asia/Makassar — Gorontalo/Pohuwato)
  with day_series as (
    select generate_series(
      (date_trunc('day', now() at time zone 'Asia/Makassar'))::date - (v_days - 1),
      (date_trunc('day', now() at time zone 'Asia/Makassar'))::date,
      interval '1 day'
    )::date as day_date
  ),
  grouped as (
    select
      (e.created_at at time zone 'Asia/Makassar')::date as day_date,
      count(*) filter (where e.event_type = 'open') as opens,
      count(*) filter (where e.event_type = 'read') as reads,
      count(*) filter (where e.event_type = 'share') as shares
    from public.announcement_events e
    where e.created_at >= v_since
      and (p_announcement_id is null or e.announcement_id = p_announcement_id)
    group by 1
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'date', to_char(ds.day_date, 'YYYY-MM-DD'),
        'label', to_char(ds.day_date, 'DD Mon'),
        'opens', coalesce(g.opens, 0),
        'reads', coalesce(g.reads, 0),
        'shares', coalesce(g.shares, 0)
      )
      order by ds.day_date asc
    ),
    '[]'::jsonb
  )
  into v_daily
  from day_series ds
  left join grouped g on g.day_date = ds.day_date;

  -- Distribusi share per kanal media sosial
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'channel', coalesce(sub.channel, 'lainnya'),
        'count', sub.cnt
      )
      order by sub.cnt desc
    ),
    '[]'::jsonb
  )
  into v_channels
  from (
    select e.channel, count(*)::integer as cnt
    from public.announcement_events e
    where e.event_type = 'share'
      and e.created_at >= v_since
      and (p_announcement_id is null or e.announcement_id = p_announcement_id)
    group by e.channel
  ) sub;

  -- Performa per artikel dalam rentang waktu
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', a.id,
        'title', a.title,
        'category', a.category,
        'published_at', a.published_at,
        'is_published', a.is_published,
        'opens', coalesce(ev.opens, 0),
        'reads', coalesce(ev.reads, 0),
        'shares', coalesce(ev.shares, 0),
        'unique_visitors', coalesce(ev.uniq, 0),
        'all_time_opens', a.views_count,
        'all_time_reads', a.reads_count,
        'all_time_shares', a.shares_count
      )
      order by coalesce(ev.opens, 0) desc, a.published_at desc
    ),
    '[]'::jsonb
  )
  into v_per_article
  from public.pengkab_announcements a
  left join (
    select
      e.announcement_id,
      count(*) filter (where e.event_type = 'open')::integer as opens,
      count(*) filter (where e.event_type = 'read')::integer as reads,
      count(*) filter (where e.event_type = 'share')::integer as shares,
      count(distinct e.visitor_id) filter (where e.visitor_id is not null)::integer as uniq
    from public.announcement_events e
    where e.created_at >= v_since
    group by e.announcement_id
  ) ev on ev.announcement_id = a.id
  where p_announcement_id is null or a.id = p_announcement_id;

  return jsonb_build_object(
    'summary', v_summary,
    'daily', v_daily,
    'channels', v_channels,
    'articles', v_per_article
  );
end;
$$;

grant execute on function public.admin_get_news_analytics(integer, uuid) to authenticated;
