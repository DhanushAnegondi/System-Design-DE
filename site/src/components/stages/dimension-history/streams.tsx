// The same load from a Snowflake stream. Every row comes from scripts/simulate_streams.py. Server side.
import { Code, Rows } from "@/components/page/data-blocks";
import simulated from "@/generated/modeling/scd-streams.json";
import { StreamPicker } from "./streams-picker";
import { Simulated } from "@/components/proto/readouts/simulated";

const { scd } = simulated;
type Version = [from: string, to: string | null, name: string, capacity: number, zone: string, active: boolean];

const versions = (rows: unknown) =>
  (rows as Version[]).map(([from, to, name, capacity, zone]) => ({ valid_from: from, valid_to: to ?? "open", name, capacity: String(capacity), zone }));
const zones = (counts: Record<string, number>) => Object.entries(counts).map(([zone, rides]) => `${zone} ${rides}`).join(", ");
const wrong = scd.mirror.rides_by_zone.Harbor - scd.mirror_after_each.rides_by_zone.Harbor;

export const StreamRuns = () => (
  <>
    <p>Station S1 moves to Old Town on 07-10, is renamed on 07-15 and gets capacity 24 on 07-20.</p>
    <Simulated />
    <StreamPicker
      runs={[
        { value: "each", label: "After each change", rows: versions(scd.mirror_after_each.versions), says: `July rides by zone: ${zones(scd.mirror_after_each.rides_by_zone)}. The move is dated 07-10, when it happened.` },
        { value: "once", label: "Once, after two changes", rows: versions(scd.mirror.versions), says: `July rides by zone: ${zones(scd.mirror.rides_by_zone)}. No task run came between the move and the rename, so the stream held only the later row and dated the move 07-15: ${wrong} rides land in the wrong zone.` },
      ]}
    />
  </>
);

const PROCEDURE = `CREATE PROCEDURE load_stations()
RETURNS VARCHAR
LANGUAGE SQL
AS $$
DECLARE
  bad_ids NUMBER;
  bad_input EXCEPTION (-20002, 'Empty or repeated station id');
BEGIN
  BEGIN TRANSACTION;

  SELECT COUNT(*) INTO :bad_ids FROM (
    SELECT station_id FROM station_stream
    GROUP BY station_id, METADATA$ACTION
    HAVING station_id IS NULL OR COUNT(*) > 1);
  IF (bad_ids > 0) THEN
    RAISE bad_input;
  END IF;

  DELETE FROM station_batch;
  INSERT INTO station_batch
    (station_id, source_version, effective_at, name, capacity,
     zone, is_active, row_hash, change_action)
  SELECT station_id, source_version, effective_at, name, capacity,
    zone, is_active,
    HASH(effective_at, name, capacity, zone, is_active),
    METADATA$ACTION
  FROM station_stream
  QUALIFY ROW_NUMBER() OVER (PARTITION BY station_id
    ORDER BY IFF(METADATA$ACTION = 'INSERT', 0, 1)) = 1;

  INSERT INTO held_input
    (station_id, source_version, row_hash, reason)
  SELECT station_id, source_version, row_hash, reason FROM (
    SELECT b.station_id, b.source_version, b.row_hash,
      CASE
        WHEN b.change_action = 'DELETE' THEN 'hard_delete'
        WHEN b.source_version = t.source_version
          AND b.row_hash <> t.row_hash THEN 'conflict'
        WHEN (t.source_version IS NULL
            OR b.source_version > t.source_version)
          AND (d.capacity IS DISTINCT FROM b.capacity
            OR d.zone IS DISTINCT FROM b.zone
            OR d.is_active IS DISTINCT FROM b.is_active)
          AND b.effective_at <= d.valid_from THEN 'late_change'
      END AS reason
    FROM station_batch b
    LEFT JOIN station_state t ON t.station_id = b.station_id
    LEFT JOIN dim_station d
      ON d.station_id = b.station_id AND d.is_current)
  WHERE reason IS NOT NULL;

  DELETE FROM station_batch USING station_state t
  WHERE station_batch.station_id = t.station_id
    AND station_batch.source_version <= t.source_version;
  DELETE FROM station_batch USING held_input h
  WHERE station_batch.station_id = h.station_id
    AND station_batch.source_version = h.source_version
    AND station_batch.row_hash = h.row_hash;

  MERGE INTO dim_station d
  USING station_batch b
    ON d.station_id = b.station_id AND d.is_current
  WHEN MATCHED AND (d.capacity IS DISTINCT FROM b.capacity
      OR d.zone IS DISTINCT FROM b.zone
      OR d.is_active IS DISTINCT FROM b.is_active)
    THEN UPDATE SET valid_to = b.effective_at, is_current = FALSE;

  INSERT INTO dim_station (station_id, name, capacity, zone,
    is_active, valid_from, valid_to, is_current)
  SELECT b.station_id, b.name, b.capacity, b.zone,
    b.is_active, b.effective_at, NULL, TRUE
  FROM station_batch b
  WHERE NOT EXISTS (
    SELECT 1 FROM dim_station d
    WHERE d.station_id = b.station_id AND d.is_current);

  UPDATE dim_station SET name = b.name
  FROM station_batch b
  WHERE dim_station.station_id = b.station_id;

  MERGE INTO station_state t
  USING station_batch b ON t.station_id = b.station_id
  WHEN MATCHED THEN UPDATE SET
    source_version = b.source_version, row_hash = b.row_hash
  WHEN NOT MATCHED THEN INSERT (station_id, source_version, row_hash)
    VALUES (b.station_id, b.source_version, b.row_hash);

  COMMIT;
  RETURN 'applied';
END;
$$;`;

export const StreamSql = () => (
  <>
    <p>The standard-stream mirror version, complete.</p>
    <Code>{PROCEDURE}</Code>
  </>
);

const same = (rows: unknown) => JSON.stringify(rows) === JSON.stringify(scd.mirror.versions);
const outcome = (run: { versions: unknown; held: unknown }) => {
  const [held] = run.held as [number, string][];
  if (held) return `held: ${held[1]}`;
  return same(run.versions) ? "ignored" : "applied";
};

export function StreamRefusals() {
  const gone = scd.soft_delete.versions as unknown as Version[];
  const closed = gone.at(-2)![1] !== null && gone.at(-1)![5] === false;
  const hard = (scd.hard_delete.held as [number, string][])[0][1];
  return (
    <>
    <Simulated />
    <Rows
      caption="What the mirror-table task does with a doubtful record"
      rows={[
        ["an older source version", outcome(scd.stale)],
        ["same version, other content", outcome(scd.conflict)],
        ["a zone change dated before the current version starts", outcome(scd.late)],
        ["the app marks the station inactive", closed ? "current version closed, inactive one added" : "not closed"],
        ["the row is deleted outright", `held: ${hard}`],
      ].map(([record, does]) => ({ record, "the task": does }))}
    />
    </>
  );
}

export function StreamFailure() {
  const { after_failure, after_retry, after_empty_rerun } = scd.failure;
  const unchanged = JSON.stringify(after_empty_rerun) === JSON.stringify(after_retry);
  return (
    <>
      <p>
        The move and the rename were waiting when a run failed after closing the version. It left {after_failure.length} version, still open: the close was rolled back and the stream kept its place. The capacity change arrived before the retry, and the retry read it too. The move is then dated 07-20, not 07-10.
      </p>
      <Simulated />
      <Rows caption="After the retry" rows={versions(after_retry)} />
      <p>Running the task again with nothing new {unchanged ? "changed nothing" : "changed rows"}.</p>
    </>
  );
}

export function StreamAnswer() {
  return (
    <>
      <Simulated />
      <Rows caption="From the mirror table" rows={versions(scd.mirror.versions)} />
      <p>Rides at ride time: {zones(scd.mirror.rides_by_zone)}.</p>
      <Rows caption="From the change log" rows={versions(scd.log.versions)} />
      <p>Rides: {zones(scd.log.rides_by_zone)}. These are the versions the PostgreSQL capture gave above.</p>
    </>
  );
}
