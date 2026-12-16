create table if not exists public.guest_ai_rate_limits (
    visitor_hash text primary key check (visitor_hash ~ '^[0-9a-f]{64}$'),
    minute_bucket bigint not null,
    minute_count integer not null default 0 check (minute_count >= 0),
    day_bucket bigint not null,
    day_count integer not null default 0 check (day_count >= 0),
    updated_at timestamptz not null default now()
);

alter table public.guest_ai_rate_limits enable row level security;
revoke all on table public.guest_ai_rate_limits from public, anon, authenticated;
grant all on table public.guest_ai_rate_limits to service_role;

create index if not exists guest_ai_rate_limits_updated_at_idx
    on public.guest_ai_rate_limits (updated_at);

create or replace function public.consume_guest_ai_request(
    p_visitor_hash text,
    p_minute_limit integer,
    p_daily_limit integer
)
returns table (
    allowed boolean,
    remaining_per_minute integer,
    remaining_per_day integer,
    retry_after_seconds integer,
    reason text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_now timestamptz := clock_timestamp();
    v_minute_bucket bigint;
    v_day_bucket bigint;
    v_minute_count integer;
    v_day_count integer;
    v_retry_after_seconds integer := 0;
    v_reason text;
begin
    if p_visitor_hash is null
        or p_minute_limit is null
        or p_daily_limit is null
        or p_visitor_hash !~ '^[0-9a-f]{64}$'
        or p_minute_limit < 1
        or p_daily_limit < 1 then
        raise exception 'Invalid guest rate-limit arguments';
    end if;

    v_minute_bucket := floor(extract(epoch from v_now) / 60)::bigint;
    v_day_bucket := floor(extract(epoch from v_now) / 86400)::bigint;

    delete from public.guest_ai_rate_limits
    where updated_at < v_now - interval '30 days';

    insert into public.guest_ai_rate_limits (
        visitor_hash,
        minute_bucket,
        minute_count,
        day_bucket,
        day_count,
        updated_at
    )
    values (p_visitor_hash, v_minute_bucket, 0, v_day_bucket, 0, v_now)
    on conflict (visitor_hash) do nothing;

    select
        case when limits.minute_bucket = v_minute_bucket then limits.minute_count else 0 end,
        case when limits.day_bucket = v_day_bucket then limits.day_count else 0 end
    into v_minute_count, v_day_count
    from public.guest_ai_rate_limits as limits
    where limits.visitor_hash = p_visitor_hash
    for update;

    if v_minute_count >= p_minute_limit then
        v_retry_after_seconds := (60 - mod(floor(extract(epoch from v_now))::bigint, 60))::integer;
        v_reason := 'minute';
    end if;

    if v_day_count >= p_daily_limit then
        v_retry_after_seconds := greatest(
            v_retry_after_seconds,
            (86400 - mod(floor(extract(epoch from v_now))::bigint, 86400))::integer
        );
        v_reason := 'day';
    end if;

    if v_retry_after_seconds > 0 then
        return query
        select false, 0, 0, v_retry_after_seconds, v_reason;
        return;
    end if;

    update public.guest_ai_rate_limits
    set minute_bucket = v_minute_bucket,
        minute_count = v_minute_count + 1,
        day_bucket = v_day_bucket,
        day_count = v_day_count + 1,
        updated_at = v_now
    where visitor_hash = p_visitor_hash;

    return query
    select
        true,
        p_minute_limit - v_minute_count - 1,
        p_daily_limit - v_day_count - 1,
        0,
        null::text;
end;
$$;

revoke all on function public.consume_guest_ai_request(text, integer, integer)
    from public, anon, authenticated;
grant execute on function public.consume_guest_ai_request(text, integer, integer)
    to service_role;
