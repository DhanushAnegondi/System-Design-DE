-- G19 daily builds: the checks src/sdde/product_analytics.py runs after each build of model.sql, and the tempting
-- variants it compares with the model: keys renumbered on every build, rows not deduplicated, a batch chosen by the
-- source's own time or by the highest load id built, days marked by events only, and raw events deleted without
-- telling the build.

-- step: check
-- After each build: every play of each load not yet checked has its fact row, with all the time its events show; a
-- load committed but never built, or recorded as built by a run that died, is not yet checked. Every play on a day
-- still rebuildable sits on the listener and track versions valid at its start (-1 only when none is) and on its own
-- listener; no key is given to two versions; each track's credit weights add to 1, so the weighted streams add to
-- the streams. A load that commits while the build runs would show at the next check; none does here.
with load_play as (
  select play_id, max(ms_played) as ms_played
  from events
  where load_id not in (select load_id from checked_loads)
    and event_type in ('play_start', 'play_progress', 'play_end')
  group by play_id
),
right_key as (
  select f.play_id, coalesce(u.user_key, -1) as user_key, coalesce(t.track_key, -1) as track_key
  from fact_play f
  left join dim_user u
    on u.user_id = f.user_id and f.start_at >= u.valid_from and f.start_at < u.valid_to
  left join dim_track t
    on t.track_id = f.track_id and f.start_at >= t.valid_from and f.start_at < t.valid_to
)
select count(*) as rows,
       (select count(*) from load_play b left join fact_play f using (play_id)
        where f.play_id is null or f.ms_played < coalesce(b.ms_played, 0)) as incomplete,
       count(*) filter (where (f.user_key <> r.user_key or f.track_key <> r.track_key)
                          and f.local_date > (select since from raw_events_kept)) as off_version,
       count(*) filter (where f.user_key <> -1
                          and u.user_id is distinct from f.user_id) as other_listener,
       (select count(*) - count(distinct user_key) from dim_user)
         + (select count(*) - count(distinct track_key) from dim_track) as shared_keys,
       (select count(*) from (select track_id from credit group by track_id
                              having sum(weight) <> 1)) as weights_off,
       (select count(*) from touched) as days_marked,
       (select min(local_date) from touched) as oldest_day
from fact_play f
join right_key r using (play_id)
left join dim_user u on u.user_key = f.user_key;

-- step: checked
-- After the check: the loads built so far are checked.
insert into checked_loads
select distinct load_id from built_loads where load_id not in (select load_id from checked_loads);

-- step: snapshot
-- What a fact row means, whatever its key numbers: compared between the daily builds and one full build.
select f.play_id, u.user_id, u.valid_from as user_from, t.track_id, t.valid_from as track_from,
       f.local_date, f.ms_played, f.is_stream, f.is_skip, f.start_inferred
from fact_play f
left join dim_user u using (user_key)
left join dim_track t using (track_key)
order by f.play_id;

-- step: left_behind
-- After the last build: plays still on the unknown key, and streams on a track version not valid at their start.
select count(*) filter (where f.user_key = -1) as unknown_listener,
       count(*) filter (where f.track_key = -1) as unknown_track,
       count(*) filter (where f.is_stream and f.track_key <> coalesce(t.track_key, -1)) as streams_old_label
from fact_play f
left join dim_track t
  on t.track_id = f.track_id and f.start_at >= t.valid_from and f.start_at < t.valid_to;

-- step: keys
select user_key, user_id, valid_from from dim_user where user_key > 0 order by user_key;

-- step: dim_user_renumbered
-- Wrong: numbers every version afresh on each build, so one new version shifts the keys after it.
create or replace table dim_user as
with versions as (
  select user_id, first_plan as plan, signup_at as valid_from from accounts
  union all
  select user_id, plan, effective_at from plan_changes
)
select row_number() over (order by user_id, valid_from) as user_key,
       user_id, plan, valid_from,
       coalesce(lead(valid_from) over (partition by user_id order by valid_from),
                'infinity'::timestamptz) as valid_to
from versions;

-- step: dim_track_renumbered
create or replace table dim_track as
select row_number() over (order by track_id, valid_from) as track_key,
       track_id, album_id, genre, label_id, valid_from,
       coalesce(lead(valid_from) over (partition by track_id order by valid_from),
                'infinity'::timestamptz) as valid_to
from track_versions;

-- step: dim_user_repeated
-- Wrong: every row a source sent is kept, so a resent change gives a second row with the same key, and a resent
-- account file doubles the retention cohort.
create or replace table account as select * exclude (load_id) from accounts;
create or replace table plan_change as select * exclude (load_id) from plan_changes;
create or replace table user_version as
select user_id, first_plan as plan, signup_at as valid_from from account
union all
select user_id, plan, effective_at from plan_change;
insert into key_user
select user_id, valid_from,
       (select coalesce(max(user_key), 0) from key_user)
         + row_number() over (order by user_id, valid_from)
from (select distinct user_id, valid_from from user_version) v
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

-- step: credit_repeated
-- Wrong: every credit row the catalogue sent is kept, so a resent file doubles each artist's weighted streams.
create or replace table credit as select * exclude (load_id, updated_at) from credits;

-- step: touched_by_stamp
-- Wrong: takes the rows the source stamped after the last build's load, so a row stamped before it and loaded
-- after it is never taken, and its day is rebuilt only if another row marks it.
create or replace table touched as
with since as (
  select max(loaded_at) as stamp from loads where load_id in (select load_id from built_loads)
),
batch_play as (
  select play_id,
         cast(timezone(tz, event_at - to_milliseconds(coalesce(ms_played, 0))) as date) as local_date
  from events
  where received_at > coalesce((select stamp from since), '-infinity'::timestamptz)
    and event_type in ('play_start', 'play_progress', 'play_end')
),
new_user as (
  select user_id, signup_at as valid_from from accounts where load_id in (select load_id from batch)
  union all
  select user_id, effective_at from plan_changes
  where received_at > coalesce((select stamp from since), '-infinity'::timestamptz)
),
new_track as (
  select track_id, valid_from from track_versions where load_id in (select load_id from batch)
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

-- step: touched_by_events
-- Wrong: marks only the days of the batch's plays, so a late plan change, track version or account marks nothing.
create or replace table touched as
with batch_play as (
  select play_id,
         cast(timezone(tz, event_at - to_milliseconds(coalesce(ms_played, 0))) as date) as local_date
  from events
  where load_id in (select load_id from batch)
    and event_type in ('play_start', 'play_progress', 'play_end')
)
select local_date
from (select local_date from batch_play
      union
      select local_date from fact_play where play_id in (select play_id from batch_play))
where local_date > (select since from raw_events_kept);

-- step: batch_by_high_water
-- Wrong: takes the loads above the highest id built and records them at once, as a high-water mark does. A load
-- that commits after one with a higher id is never taken, and a build that dies after this step is rerun on nothing.
create or replace table batch as
select load_id from loads
where load_id > (select coalesce(max(load_id), 0) from built_loads);
insert into built_loads select load_id from batch;

-- step: purge
-- The retention job: raw events older than 1 November are deleted, and the build is told the first date still held.
delete from events where event_at < timestamptz '2026-11-01 00:00:00+00';
update raw_events_kept set since = date '2026-11-01';

-- step: purge_unannounced
-- Wrong: deletes the same events without telling the build, which then rebuilds old days from what is left.
delete from events where event_at < timestamptz '2026-11-01 00:00:00+00';
