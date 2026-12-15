-- G19 music-streaming model: the metric questions, each the right way and the tempting wrong way, run after
-- model.sql. November 2026 is the month asked about; a day is the listener's local day unless a step says not.

-- step: counts
select count(*) as raw_rows,
       count(distinct event_id) as events,
       count(*) filter (where event_type = 'play_start') as starts_raw,
       count(*) filter (where event_type = 'play_progress') as progress_raw
from events
where play_id in (select play_id from fact_play
                  where local_date between date '2026-11-01' and date '2026-11-30');

-- step: orphans
-- Every play_id in the events has one fact row, and every row found its versions (key -1 when not). Over the
-- whole run. A play with no start event is kept with an inferred start; a check over start events alone misses it.
select count(*) filter (where f.play_id is null) as missing,
       count(*) filter (where f.user_key = -1 or f.track_key = -1) as unknown,
       count(*) filter (where f.start_inferred) as no_start,
       count(*) filter (where f.start_inferred and f.is_stream) as no_start_streams
from (select distinct play_id from events_clean
      where event_type in ('play_start', 'play_progress', 'play_end')) e
left join fact_play f using (play_id);

-- step: plays
select count(*) as plays,
       count(*) filter (where is_stream) as streams,
       count(*) filter (where is_skip) as skips,
       count(*) filter (where is_stream and play_id not in (
         select play_id from events_clean where event_type = 'play_end')) as streams_without_end,
       count(*) filter (where play_id not in (
         select play_id from events_clean where event_type = 'play_end')) as plays_without_end
from fact_play
where local_date between date '2026-11-01' and date '2026-11-30';

-- step: day_by_zone
select tz,
       count(distinct user_id) filter (where local_date = date '2026-11-19') as local_day,
       count(distinct user_id) filter (where cast(start_at as date) = date '2026-11-19') as utc_day
from fact_play
where is_stream
group by tz
order by tz;

-- step: zone_month
select tz,
       count(*) as streams,
       count(*) filter (where local_date <> cast(start_at as date)) as other_utc_date
from fact_play
where is_stream and local_date between date '2026-11-01' and date '2026-11-30'
group by tz
order by tz;

-- step: month
select count(distinct user_id) as mau,
       approx_count_distinct(user_id) as mau_approx,
       (select sum(dau) from (
          select count(*) as dau from fact_user_day
          where streams > 0 and local_date between date '2026-11-01' and date '2026-11-30'
          group by local_date)) as summed_dau,
       count(*) as active_user_days
from fact_user_day
where streams > 0 and local_date between date '2026-11-01' and date '2026-11-30';

-- step: week
select count(distinct user_id) as weekly,
       count(*) as summed_daily
from fact_user_day
where streams > 0 and local_date between date '2026-11-16' and date '2026-11-22';

-- step: bridge
select count(distinct f.play_id) as streams,
       count(*) as summed_over_artists,
       sum(c.weight) as weighted
from fact_play f
join credit c on c.track_id = f.track_id
where f.is_stream and f.local_date between date '2026-11-01' and date '2026-11-30';

-- step: credits_shape
select artists, count(*) as tracks
from (select track_id, count(*) as artists from credit group by track_id)
group by artists
order by artists;

-- step: by_plan
with plays as (
  select f.play_id, f.is_skip, f.is_stream,
         u.plan as by_effective,
         a.plan as by_arrival,
         c.plan as by_current
  from fact_play f
  join dim_user u using (user_key)
  join dim_user_by_arrival a
    on a.user_id = f.user_id and f.start_at >= a.valid_from and f.start_at < a.valid_to
  join dim_user c on c.user_id = f.user_id and c.valid_to = 'infinity'::timestamptz
  where f.local_date between date '2026-11-01' and date '2026-11-30'
)
select 'effective' as model, by_effective as plan, count(*) as plays,
       count(*) filter (where is_stream) as streams, count(*) filter (where is_skip) as skips
from plays group by all
union all
select 'arrival', by_arrival, count(*), count(*) filter (where is_stream),
       count(*) filter (where is_skip)
from plays group by all
union all
select 'current', by_current, count(*), count(*) filter (where is_stream),
       count(*) filter (where is_skip)
from plays group by all
order by model, plan;

-- step: repointed
select count(*) as plays
from fact_play f
join dim_user_by_arrival a
  on a.user_id = f.user_id and f.start_at >= a.valid_from and f.start_at < a.valid_to
join dim_user u on u.user_key = f.user_key
where u.plan <> a.plan and f.local_date between date '2026-11-01' and date '2026-11-30';

-- step: late_changes
select count(*) as changes,
       count(*) filter (where received_at - effective_at > interval 1 day) as over_a_day,
       max(received_at - effective_at) as longest
from plan_change
where effective_at >= timestamptz '2026-11-01 00:00:00+00';

-- step: month_end
-- Premium listeners when each one's November ended, from every change, and from the changes known on
-- 1 December at 12:00 UTC.
with month_end as (
  select user_id, timezone(home_tz, timestamp '2026-12-01 00:00:00') as at from account
),
known as (
  select user_id, first_plan as plan, signup_at as valid_from from account
  union all
  select user_id, plan, effective_at from plan_change
  where received_at <= timestamptz '2026-12-01 12:00:00+00'
),
known_versions as (
  select user_id, plan, valid_from,
         coalesce(lead(valid_from) over (partition by user_id order by valid_from),
                  'infinity'::timestamptz) as valid_to
  from known
)
select (select count(*) from dim_user u join month_end m using (user_id)
        where u.plan = 'premium' and m.at >= u.valid_from and m.at < u.valid_to) as premium,
       (select count(*) from known_versions u join month_end m using (user_id)
        where u.plan = 'premium' and m.at >= u.valid_from and m.at < u.valid_to) as premium_known;

-- step: late
with seen as (
  select local_date, user_id, stream_seen_at, start_at,
         timezone('UTC', cast(local_date + 1 as timestamp) + interval 12 hour) as first_build
  from fact_play
  where is_stream and local_date between date '2026-11-01' and date '2026-11-30'
)
select count(*) as streams,
       count(*) filter (where stream_seen_at <= first_build) as in_first_build,
       count(*) filter (where stream_seen_at <= first_build + interval 2 day) as with_two_day_rebuild,
       count(distinct user_id) filter (where local_date = date '2026-11-19') as day_users,
       count(distinct user_id) filter (
         where local_date = date '2026-11-19' and stream_seen_at <= first_build) as day_users_first_build,
       max(stream_seen_at - start_at) as longest_wait
from seen;

-- step: month_close
-- November's streams as a royalty report run at each time would see them. The last November local day ends at
-- 08:00 UTC on 1 December in Los Angeles; a play up to 7 days late is in by the build of 8 December, 12:00 UTC.
select count(*) as streams,
       count(*) filter (where stream_seen_at <= timestamptz '2026-12-01 12:00:00+00') as on_1_december,
       count(*) filter (where stream_seen_at <= timestamptz '2026-12-08 12:00:00+00') as on_8_december
from fact_play
where is_stream and local_date between date '2026-11-01' and date '2026-11-30';

-- step: approx_spread
-- The same November listeners under 200 other names: how far one approx_count_distinct result can miss.
with listeners as (
  select distinct user_id from fact_user_day
  where streams > 0 and local_date between date '2026-11-01' and date '2026-11-30'
),
runs as (
  select k, approx_count_distinct(user_id || '#' || k) as estimate
  from listeners, range(200) t(k)
  group by k
)
select count(*) as runs,
       round(100 * sqrt(avg(power(estimate / (select count(*) from listeners) - 1, 2))), 1) as rms,
       round(100 * max(abs(estimate / (select count(*) from listeners) - 1)), 1) as worst
from runs;

-- step: sessions_split
-- Over the whole run: a session that crosses local midnight is one session, or two if days are sessionized apart.
with by_day as (
  select start_at - lag(start_at) over (partition by user_id, local_date order by start_at, play_id) as gap
  from fact_play
)
select (select count(*) from (select distinct user_id, session_start from play_session)) as sessions,
       (select count(*) from by_day where gap is null or gap > interval 30 minute) as split_by_day,
       (select count(*) from (
          select s.user_id, s.session_start
          from play_session s
          join fact_play f on f.play_id = s.play_id
          group by s.user_id, s.session_start
          having count(distinct f.local_date) > 1)) as across_midnight;

-- step: retention_wrong
with firsts as (
  select user_id, min(local_date) as day0
  from fact_user_day
  where streams > 0 and local_date between date '2026-11-01' and date '2026-11-30'
  group by user_id
),
cohort as (select * from firsts where day0 between date '2026-11-01' and date '2026-11-23')
select count(*) as cohort,
       count(d.user_id) as retained
from cohort c
left join fact_user_day d
  on d.user_id = c.user_id and d.local_date = c.day0 + 7 and d.streams > 0;

-- step: funnel
-- Each step is a subset of the one before: a play tagged as from search counts only for a listener who searched.
with searched as (
  select distinct e.user_id
  from events_clean e
  where e.event_type = 'search'
    and cast(timezone(e.tz, e.event_at) as date) between date '2026-11-01' and date '2026-11-30'
),
from_search as (
  select * from fact_play
  where source = 'search' and local_date between date '2026-11-01' and date '2026-11-30'
    and user_id in (select user_id from searched)
)
select (select count(*) from searched) as searched,
       (select count(distinct user_id) from from_search) as played,
       (select count(distinct user_id) from from_search where is_stream) as streamed,
       (select count(distinct f.user_id) from from_search f
        join events_clean e on e.play_id = f.play_id and e.event_type = 'playlist_add'
        where f.is_stream) as added;

-- step: track_history
-- Streams of the six tracks sold on 16 November, by the label that held each track when it was played.
select t.label_id, count(*) as streams
from fact_play f
join dim_track t using (track_key)
where f.is_stream and f.local_date between date '2026-11-01' and date '2026-11-30'
  and f.track_id in (select track_id from dim_track group by track_id having count(*) > 1)
group by t.label_id
order by t.label_id;
