-- G19 music-streaming model: the statements src/sdde/product_analytics.py runs on DuckDB, in order. The page
-- prints the model steps as written here, less comments (site/tests/component/product-analytics-model.test.tsx).
-- Every instant is a timestamptz; the session time zone is set to UTC before the first step.
-- One build handles one batch: the loads not yet built. A full build is one batch that holds every load, so the
-- daily builds and a full build run the same statements.

-- step: schema
-- Each source row carries the load_id of the warehouse load that wrote it; `loads` gets a row when a load commits.
-- Each source sets updated_at when it writes a row; billing also gives each plan change its own change_id.
create table loads (load_id integer, loaded_at timestamptz);
create table accounts (
  user_id varchar, signup_at timestamptz, home_tz varchar, first_plan varchar, updated_at timestamptz,
  load_id integer
);
create table plan_changes (
  change_id varchar, user_id varchar, plan varchar, effective_at timestamptz, received_at timestamptz,
  updated_at timestamptz, load_id integer
);
create table track_versions (
  track_id varchar, album_id varchar, genre varchar, label_id varchar, valid_from timestamptz,
  updated_at timestamptz, load_id integer
);
create table credits (
  track_id varchar, artist_id varchar, role varchar, weight decimal(3, 2), updated_at timestamptz,
  load_id integer
);
create table events (
  event_id varchar, event_type varchar, user_id varchar, device_id varchar, play_id varchar,
  track_id varchar, source varchar, ms_played integer, end_reason varchar, tz varchar,
  event_at timestamptz, received_at timestamptz, load_id integer
);
-- The first UTC date whose raw events are all still held; the job that deletes expired events moves it.
create table raw_events_kept (since date);
insert into raw_events_kept values ('-infinity');
-- Kept from one build to the next: the loads built, the key maps, the sessions and the two facts.
create table built_loads (load_id integer);
create table key_user (user_id varchar, valid_from timestamptz, user_key integer);
create table key_track (track_id varchar, valid_from timestamptz, track_key integer);
create table play_session (
  play_id varchar, user_id varchar, start_at timestamptz, session_start timestamptz
);
create table fact_play (
  play_id varchar, user_key integer, track_key integer, user_id varchar, track_id varchar,
  device_id varchar, source varchar, tz varchar, start_at timestamptz, start_inferred boolean,
  local_date date, ms_played integer, end_reason varchar, is_stream boolean, is_skip boolean,
  stream_seen_at timestamptz
);
create table fact_user_day (
  user_id varchar, local_date date, plan varchar, plays bigint, streams bigint, skips bigint,
  ms_played bigint
);
-- The model check's own record (rebuild.sql): the loads whose plays it has compared with the fact.
create table checked_loads (load_id integer);

-- step: batch
-- The loads this build takes: every committed load not yet built, whatever its id or commit order. They are
-- recorded as built by the last step, so a build that dies takes the same loads again when rerun.
create or replace table batch as
select load_id from loads
where load_id not in (select load_id from built_loads);

-- step: dim_user
-- One row per account and per plan change, the copy the source wrote last: a resend adds nothing, a corrected time
-- replaces the old one, and an old file sent again cannot undo a correction. Then one version per listener and start.
-- A version's key is given once and kept: new versions get the next numbers, old ones are never renumbered. An
-- erased listener's key row stays, without its user_id, so its number is never given again.
create or replace table account as
select * exclude (load_id)
from accounts
qualify row_number() over (partition by user_id order by updated_at desc, load_id desc) = 1;
create or replace table plan_change as
select * exclude (load_id)
from plan_changes
qualify row_number() over (partition by change_id order by updated_at desc, load_id desc) = 1;
create or replace table user_version as
select user_id, plan, valid_from
from (select user_id, first_plan as plan, signup_at as valid_from, 0 as source, updated_at
      from account
      union all
      select user_id, plan, effective_at, 1, updated_at from plan_change)
qualify row_number() over (partition by user_id, valid_from order by source desc, updated_at desc) = 1;
insert into key_user
select user_id, valid_from,
       (select coalesce(max(user_key), 0) from key_user)
         + row_number() over (order by user_id, valid_from)
from user_version v
where not exists (select 1 from key_user k
                  where k.user_id = v.user_id and k.valid_from = v.valid_from);
create or replace table dim_user as
select k.user_key, v.user_id, v.plan, v.valid_from,
       coalesce(lead(v.valid_from) over (partition by v.user_id order by v.valid_from),
                'infinity'::timestamptz) as valid_to
from user_version v
join key_user k using (user_id, valid_from)
union all
select -1, null, 'unknown', '-infinity'::timestamptz, 'infinity'::timestamptz;

-- step: dim_track
-- Track versions likewise: the copy the catalogue wrote last, per track and start.
create or replace table track_version as
select * exclude (load_id, updated_at)
from track_versions
qualify row_number() over (partition by track_id, valid_from order by updated_at desc, load_id desc) = 1;
insert into key_track
select track_id, valid_from,
       (select coalesce(max(track_key), 0) from key_track)
         + row_number() over (order by track_id, valid_from)
from track_version v
where not exists (select 1 from key_track k
                  where k.track_id = v.track_id and k.valid_from = v.valid_from);
create or replace table dim_track as
select k.track_key, v.track_id, v.album_id, v.genre, v.label_id, v.valid_from,
       coalesce(lead(v.valid_from) over (partition by v.track_id order by v.valid_from),
                'infinity'::timestamptz) as valid_to
from track_version v
join key_track k using (track_id, valid_from)
union all
select -1, null, null, null, 'unknown', '-infinity'::timestamptz, 'infinity'::timestamptz;

-- step: credit
-- The bridge: one credit per track and artist, the copy the catalogue wrote last.
create or replace table credit as
select * exclude (load_id, updated_at)
from credits
qualify row_number() over (partition by track_id, artist_id order by updated_at desc, load_id desc) = 1;

-- step: touched
-- The local days this batch changes: the days of its plays (a progress or end event less the time heard gives the
-- start), and the days its listener and track rows cover, from the earliest start any copy of that row gave; that
-- also re-keys plays left on the unknown key -1. A copy of a row an earlier load brought marks nothing. A day
-- whose raw events have expired is never rebuilt, which would delete its plays: its rows stay as built. A local
-- day is at most 14 hours from its UTC date, so the date bounds only let a fact partitioned by day be pruned.
create or replace table touched as
with batch_play as (
  select play_id,
         cast(timezone(tz, event_at - to_milliseconds(coalesce(ms_played, 0))) as date) as local_date
  from events
  where load_id in (select load_id from batch)
    and event_type in ('play_start', 'play_progress', 'play_end')
),
new_user as (
  select a.user_id, o.signup_at as valid_from
  from accounts a join accounts o using (user_id)
  where a.load_id in (select load_id from batch)
    and not exists (select 1 from accounts b
                    where b.load_id not in (select load_id from batch)
                      and b.user_id = a.user_id and b.updated_at = a.updated_at)
  union all
  select c.user_id, o.effective_at
  from plan_changes c join plan_changes o using (change_id)
  where c.load_id in (select load_id from batch)
    and not exists (select 1 from plan_changes b
                    where b.load_id not in (select load_id from batch)
                      and b.change_id = c.change_id and b.updated_at = c.updated_at)
),
new_track as (
  select t.track_id, t.valid_from
  from track_versions t
  where t.load_id in (select load_id from batch)
    and not exists (select 1 from track_versions b
                    where b.load_id not in (select load_id from batch)
                      and b.track_id = t.track_id and b.valid_from = t.valid_from
                      and b.updated_at = t.updated_at)
)
select local_date
from (select local_date from batch_play
      union
      select local_date from fact_play where play_id in (select play_id from batch_play)
      union
      select f.local_date from fact_play f join new_user v
        on v.user_id = f.user_id and f.start_at >= v.valid_from
      where f.local_date >= (select cast(min(valid_from) as date) - 1 from new_user)
      union
      select f.local_date from fact_play f join new_track v
        on v.track_id = f.track_id and f.start_at >= v.valid_from
      where f.local_date >= (select cast(min(valid_from) as date) - 1 from new_track))
where local_date > (select since from raw_events_kept);

-- step: events_clean
-- Only the events of the marked days, read by UTC date with a day either side, so a raw table partitioned by
-- event date is pruned. Every copy of those events is read, whatever its load, so a resend is dropped.
create or replace table events_clean as
select *
from events
where cast(event_at as date) in (select local_date + d from touched, (values (-1), (0), (1)) r(d))
qualify row_number() over (partition by event_id order by load_id, received_at) = 1;

-- step: play
-- A play whose start event never arrived takes its start from a later event, less the time it reports heard.
create or replace table play as
select *, cast(timezone(tz, start_at) as date) as local_date
from (
  select play_id,
         any_value(user_id) as user_id,
         any_value(track_id) as track_id,
         any_value(device_id) as device_id,
         any_value(source) as source,
         any_value(tz) as tz,
         coalesce(min(event_at) filter (where event_type = 'play_start'),
                  min(event_at - to_milliseconds(ms_played))) as start_at,
         not bool_or(event_type = 'play_start') as start_inferred,
         coalesce(max(ms_played), 0) as ms_played,
         any_value(end_reason) filter (where event_type = 'play_end') as end_reason,
         min(received_at) filter (where ms_played >= 30000) as stream_seen_at
  from events_clean
  where event_type in ('play_start', 'play_progress', 'play_end')
  group by play_id
);

-- step: fact_play
delete from fact_play where local_date in (select local_date from touched);
insert into fact_play by name
select p.play_id, coalesce(u.user_key, -1) as user_key, coalesce(t.track_key, -1) as track_key,
       p.user_id, p.track_id, p.device_id, p.source, p.tz, p.start_at, p.start_inferred,
       p.local_date, p.ms_played, p.end_reason,
       p.ms_played >= 30000 as is_stream,
       coalesce(p.end_reason = 'skip' and p.ms_played < 30000, false) as is_skip,
       p.stream_seen_at
from play p
left join dim_user u
  on u.user_id = p.user_id and p.start_at >= u.valid_from and p.start_at < u.valid_to
left join dim_track t
  on t.track_id = p.track_id and p.start_at >= t.valid_from and p.start_at < t.valid_to
where p.local_date in (select local_date from touched);

-- step: sessions
-- Redone for each listener with plays on the marked days, from the start of their last session before the earliest
-- of those plays. A session is named by its first play's start, so the sessions before keep their names.
create or replace table redo as
with first_play as (
  select user_id, min(start_at) as at
  from (select user_id, start_at from fact_play
        where local_date in (select local_date from touched)
        union all
        select s.user_id, s.start_at from play_session s join fact_play f using (play_id)
        where f.local_date in (select local_date from touched))
  group by user_id
)
select r.user_id,
       coalesce(max(s.session_start), '-infinity'::timestamptz) as from_at
from first_play r
left join play_session s on s.user_id = r.user_id and s.session_start < r.at
group by r.user_id;
delete from play_session
where play_id in (select play_id from fact_play where local_date in (select local_date from touched))
   or play_id in (select s.play_id from play_session s
                  join redo r on r.user_id = s.user_id and s.start_at >= r.from_at);
insert into play_session
select play_id, user_id, start_at,
       max(case when gap is null or gap > interval 30 minute then start_at end)
         over (partition by user_id order by start_at, play_id) as session_start
from (
  select f.play_id, f.user_id, f.start_at,
         f.start_at - lag(f.start_at) over (partition by f.user_id order by f.start_at, f.play_id) as gap
  from fact_play f
  join redo r on r.user_id = f.user_id and f.start_at >= r.from_at
);

-- step: user_day
delete from fact_user_day where local_date in (select local_date from touched);
insert into fact_user_day
select f.user_id, f.local_date,
       arg_max(u.plan, f.start_at) as plan,
       count(*) as plays,
       count(*) filter (where f.is_stream) as streams,
       count(*) filter (where f.is_skip) as skips,
       sum(f.ms_played) as ms_played
from fact_play f
join dim_user u using (user_key)
where f.local_date in (select local_date from touched)
group by f.user_id, f.local_date;

-- step: done
-- Last, after every step above: the batch's loads are built.
insert into built_loads select load_id from batch;

-- step: dim_user_by_arrival
create or replace table dim_user_by_arrival as
with versions as (
  select user_id, first_plan as plan, signup_at as valid_from from account
  union all
  select user_id, plan, received_at from plan_change
)
select row_number() over (order by user_id, valid_from) as user_key,
       user_id, plan, valid_from,
       coalesce(lead(valid_from) over (partition by user_id order by valid_from),
                'infinity'::timestamptz) as valid_to
from versions;

-- step: retention
with cohort as (
  select user_id, cast(timezone(home_tz, signup_at) as date) as day0
  from account
  where cast(timezone(home_tz, signup_at) as date) between date '2026-11-01' and date '2026-11-23'
)
select count(*) as cohort,
       count(d.user_id) as retained
from cohort c
left join fact_user_day d
  on d.user_id = c.user_id and d.local_date = c.day0 + 7 and d.streams > 0;
