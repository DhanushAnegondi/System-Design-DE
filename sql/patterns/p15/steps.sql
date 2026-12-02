-- step: deliver
INSERT INTO visits.new_events (event_id, rider_id, event_at)
VALUES (%(event_id)s, %(rider_id)s, %(event_at)s)
-- step: batch_table
-- A run is one transaction: batch_table, take_batch, changed_table, add_events, hold_conflicts,
-- windows, delete_sessions, insert_sessions. One run at a time.
CREATE TEMP TABLE batch (LIKE visits.new_events) ON COMMIT DROP
-- step: take_batch
-- Takes exactly the deliveries it applies: one that lands during the run waits for the next run,
-- and a rollback puts these back.
WITH taken AS (
    DELETE FROM visits.new_events
    RETURNING event_id, rider_id, event_at
)
INSERT INTO batch
SELECT event_id, rider_id, event_at FROM taken
-- step: changed_table
CREATE TEMP TABLE changed (rider_id text, event_at timestamptz) ON COMMIT DROP
-- step: add_events
-- Only events that were not stored yet count as changes.
WITH added AS (
    INSERT INTO visits.events (event_id, rider_id, event_at)
    SELECT event_id, rider_id, event_at
    FROM batch
    ORDER BY event_id, event_at
    ON CONFLICT (event_id) DO NOTHING
    RETURNING rider_id, event_at
)
INSERT INTO changed
SELECT rider_id, event_at FROM added
-- step: hold_conflicts
INSERT INTO visits.held_events (event_id, rider_id, event_at)
SELECT n.event_id, n.rider_id, n.event_at
FROM batch AS n
INNER JOIN visits.events AS e ON n.event_id = e.event_id
WHERE (n.rider_id, n.event_at) IS DISTINCT FROM (e.rider_id, e.event_at)
ON CONFLICT DO NOTHING
-- step: erase_event
-- An erasure is a change at the erased time: run it instead of add_events and hold_conflicts.
WITH erased AS (
    DELETE FROM visits.events
    WHERE event_id = %(event_id)s
    RETURNING rider_id, event_at
)
INSERT INTO changed
SELECT rider_id, event_at FROM erased
-- step: windows
-- Per rider: the sessions that end after (first change - 10 minutes) and start before
-- (last change + 10 minutes), stretched to cover the changes themselves.
CREATE TEMP TABLE windows ON COMMIT DROP AS
WITH span AS (
    SELECT rider_id, min(event_at) AS first_at, max(event_at) AS last_at
    FROM changed
    GROUP BY rider_id
)
SELECT
    c.rider_id,
    least(c.first_at, min(s.session_start)) AS from_at,
    greatest(c.last_at, max(s.session_end)) AS to_at
FROM span AS c
LEFT JOIN visits.sessions AS s
    ON c.rider_id = s.rider_id
    AND s.session_end > c.first_at - interval '10 minutes'
    AND s.session_start < c.last_at + interval '10 minutes'
GROUP BY c.rider_id, c.first_at, c.last_at
-- step: delete_sessions
DELETE FROM visits.sessions AS s
USING windows AS w
WHERE s.rider_id = w.rider_id AND s.session_start BETWEEN w.from_at AND w.to_at
RETURNING s.rider_id, to_char(s.session_start, 'HH24:MI')
-- step: insert_sessions
INSERT INTO visits.sessions (rider_id, session_start, session_end, events)
WITH with_previous AS (
    SELECT
        e.rider_id,
        e.event_id,
        e.event_at,
        lag(e.event_at) OVER (PARTITION BY e.rider_id ORDER BY e.event_at, e.event_id) AS previous_at
    FROM visits.events AS e
    INNER JOIN windows AS w
        ON e.rider_id = w.rider_id AND e.event_at BETWEEN w.from_at AND w.to_at
),

marked AS (
    SELECT
        rider_id,
        event_id,
        event_at,
        CASE
            WHEN previous_at IS NULL OR event_at - previous_at >= interval '10 minutes' THEN 1
            ELSE 0
        END AS starts_session
    FROM with_previous
),

numbered AS (
    SELECT
        rider_id,
        event_at,
        sum(starts_session) OVER (PARTITION BY rider_id ORDER BY event_at, event_id) AS session_no
    FROM marked
)

SELECT rider_id, min(event_at), max(event_at), count(*)
FROM numbered
GROUP BY rider_id, session_no
-- step: upsert_only
-- The wrong way, for comparison: append to insert_sessions and leave delete_sessions out.
ON CONFLICT (rider_id, session_start) DO UPDATE
SET session_end = excluded.session_end, events = excluded.events
-- step: new_only_windows
-- The wrong way, for comparison: look at the new events alone.
CREATE TEMP TABLE windows ON COMMIT DROP AS
SELECT rider_id, min(event_at) AS from_at, max(event_at) AS to_at
FROM changed
GROUP BY rider_id
-- step: three_steps
-- The same three steps over every event, with each step as a column.
WITH with_previous AS (
    SELECT
        rider_id,
        event_id,
        event_at,
        lag(event_at) OVER (PARTITION BY rider_id ORDER BY event_at, event_id) AS previous_at
    FROM visits.events
),

marked AS (
    SELECT
        rider_id,
        event_id,
        event_at,
        previous_at,
        CASE
            WHEN previous_at IS NULL OR event_at - previous_at >= interval '10 minutes' THEN 1
            ELSE 0
        END AS starts_session
    FROM with_previous
)

SELECT
    rider_id,
    event_id,
    to_char(event_at, 'HH24:MI'),
    to_char(previous_at, 'HH24:MI'),
    starts_session,
    sum(starts_session) OVER (PARTITION BY rider_id ORDER BY event_at, event_id)::int AS session_no
FROM marked
ORDER BY rider_id, event_at, event_id
-- step: session_rows
SELECT rider_id, to_char(session_start, 'HH24:MI'), to_char(session_end, 'HH24:MI'), events
FROM visits.sessions
ORDER BY rider_id, session_start
-- step: held_rows
SELECT event_id, rider_id, to_char(event_at, 'HH24:MI')
FROM visits.held_events
ORDER BY event_id, event_at
-- step: event_count
SELECT count(*) FROM visits.events WHERE rider_id = %(rider_id)s
