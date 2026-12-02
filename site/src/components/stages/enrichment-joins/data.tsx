// The tables and numbers the lesson names, read from the simulation (scripts/capture_patterns.py p12).
import { Code, Rows } from "@/components/page/data-blocks";
import { capture, paidAt, time } from "./scenes";
import { Simulated } from "@/components/proto/readouts/simulated";

type Priced = (typeof capture.static.left)[number];

const { rides, prices, estimate, replay } = capture;

export const Inputs = () => (
  <>
    <Simulated />
    <Rows
      caption="The four rides, each 10 minutes long"
      rows={rides.map((r) => ({ ride: r.ride, zone: r.zone, ended: time(r.ended), handled: time(r.handled), paid: paidAt(r.ride) ? time(paidAt(r.ride)!) : "none" }))}
    />
    <Rows caption="Price of zone north, cents a minute" rows={prices.map((p) => ({ from: time(p.valid_from), cents: String(p.cents_per_minute) }))} />
  </>
);

export function Rerun() {
  const changed = replay.static.left.flatMap((after) => {
    const before = capture.static.left.find((r) => r.ride === after.ride)!;
    return before.cents === after.cents ? [] : [`${after.ride} goes from ${before.cents} to ${after.cents} cents on the static join`];
  });
  return (
    <p>
      When the same input runs again the next day at {time(replay.handled)}: {changed.join(", ")}, and every temporal price is as before. This assumes the price history is still there.
    </p>
  );
}

export const NoPrice = () => {
  const found = (rows: Priced[]) => rows.some((r) => r.ride === "r4");
  return (
    <>
      <Simulated />
      <Rows
        caption="Ride r4, zone east, no price"
        rows={[
          { join: "inner join", result: found(capture.temporal.inner) ? "r4 is kept" : "r4 is dropped" },
          { join: "left join", result: found(capture.temporal.left) ? "r4 is kept with an empty price" : "r4 is dropped" },
        ]}
      />
    </>
  );
};

// Syntax as on the Flink 2.3 joins page; our table and column names. Never executed.
export const TemporalSql = () => (
  <Code>{`SELECT r.ride_id, r.minutes * p.cents_per_minute AS cents
FROM ride_ends AS r
LEFT JOIN zone_prices FOR SYSTEM_TIME AS OF r.ended_at AS p
  ON r.zone = p.zone`}</Code>
);

export const IntervalSql = () => (
  <Code>{`SELECT r.ride_id, p.paid_at
FROM ride_ends r, payments p
WHERE r.ride_id = p.ride_id
  AND p.paid_at BETWEEN r.ended_at AND r.ended_at + INTERVAL '10' MINUTE`}</Code>
);

export const Estimate = () => (
  <p>
    Estimated, assuming 100 rides a second and 200 bytes each, ride side only: keeping one day is {estimate.rows_day.toLocaleString("en-US")} rows, about {(estimate.bytes_day / 1e9).toFixed(1)} GB. Keeping 10 minutes is {estimate.rows_10_minutes.toLocaleString("en-US")} rows, about {estimate.bytes_10_minutes / 1e6} MB. The engine&apos;s own overhead is not counted.
  </p>
);

const priced = (join: { inner: Priced[]; total: number }) => `${join.inner.map((r) => `${r.ride} ${r.cents}`).join(", ")}. Total ${join.total} cents.`;

const after = (ride: string) => (Date.parse(paidAt(ride)!.replace(" ", "T")) - Date.parse(rides.find((r) => r.ride === ride)!.ended.replace(" ", "T"))) / 60_000;

export function PracticeAnswer({ only }: { only: 1 | 2 | 3 | 4 | 5 }) {
  if (only === 1) return <p>{priced(capture.static)}</p>;
  if (only === 2) return <p>{priced(capture.temporal)}</p>;
  if (only === 3) {
    return (
      <p>
        Static {replay.static.total} cents: every ride is handled after the price changed. Temporal {replay.temporal.total} cents, as before, if the price history is still available.
      </p>
    );
  }
  if (only === 4) {
    const matched = capture.interval.map(([ride]) => ride);
    return (
      <p>
        {matched.join(" and ")} match. r2 was paid exactly {after("r2")} minutes after it ended, and both ends count. r3 was paid {after("r3")} minutes after it ended, so it has no match, and r4 has no payment.
      </p>
    );
  }
  return (
    <p>
      On the static or the temporal join, the inner join drops r4 and the left join keeps it with an empty price. The inner interval join of question 4 gives no row for r4.
    </p>
  );
}
