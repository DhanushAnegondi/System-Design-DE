// The tables and numbers the lesson names, read from the simulation (scripts/capture_patterns.py p14).
// The practice rows are the claim sheet's own, worked here by the code under them.
import { Rows } from "@/components/page/data-blocks";
import { Simulated } from "@/components/proto/readouts/simulated";
import { capture, WORKERS } from "./scenes";

const n = (value: number) => value.toLocaleString("en-US");
const mb = (bytes: number) => (bytes >= 1e9 ? `${bytes / 1e9} GB` : `${bytes / 1e6} MB`);
const atA = WORKERS.map((w) => ({ name: w.name, rides: w.rides.filter((r) => r.station === "A") }));

export const Inputs = () => (
  <>
    <Simulated />
    <Rows caption="The fifteen rides, by the worker that reads them" rows={WORKERS.map((w) => ({ worker: w.name, "station of each ride": w.rides.map((r) => r.station).join(", ") }))} />
  </>
);

export function Averages() {
  const { average } = capture;
  return (
    <>
      <Simulated />
      <Rows
        caption="Station A fares in cents, by worker"
        rows={atA.map((w, i) => ({
          worker: w.name,
          rides: String(w.rides.length),
          sum: n(w.rides.reduce((sum, r) => sum + r.fare_cents!, 0)),
          average: String(average.partition_averages[i]),
        }))}
      />
      <p>Averaging the three averages gives {average.average_of_averages} cents.</p>
      <p>
        Adding first and dividing once, {n(average.sum_cents)} cents over {average.count} rides is {average.merged} cents.
      </p>
    </>
  );
}

export function Riders() {
  const { distinct } = capture;
  return (
    <>
      <Simulated />
      <Rows
        caption="Riders who used station A, by worker"
        rows={atA.map((w, i) => ({ worker: w.name, riders: w.rides.map((r) => r.rider).join(", "), "different riders": String(distinct.per_partition[i]) }))}
      />
      <p>
        Adding the counts gives {distinct.summed}. Only {distinct.true} different riders used station A.
      </p>
    </>
  );
}

export function Split() {
  const { by_rider, by_position } = capture.split;
  const row = (way: string, split: typeof by_rider) => ({
    "cut station A": way,
    "rides added": `${split.counts.join(" + ")} = ${split.count}`,
    "riders added": `${split.distinct.join(" + ")} = ${split.riders}`,
  });
  return (
    <>
      <Simulated />
      <Rows caption="Station A cut into two halves" rows={[row("by rider number", by_rider), row("by row position", by_position)]} />
    </>
  );
}

export function Estimate() {
  const e = capture.estimate;
  return (
    <>
      <p>
        Estimated, assuming 1,000,000,000 rides, 100 bytes a moved row, 5,000 stations and 1,000 map tasks (the tasks that read the input), in decimal units. Sending every ride moves {mb(e.raw_bytes)}. With a local step each map task sends at most one sub-total per station, so at most {n(e.local_rows_bound)} sub-totals, {mb(e.local_bytes_bound)}.
      </p>
      <p>
        Group by rider instead, assuming 10,000,000 riders, and the same limit reads {n(e.rider_rows_bound)} sub-totals. That is no smaller than the input, so the local step may save little.
      </p>
      <p>
        The receiving side matters too. Moving {mb(e.raw_bytes)} over 200 partitions gives {mb(e.bytes_per_partition_of_200)} each on average; about {n(Math.round(e.partitions_at_64_mb / 10) * 10)} partitions bring that average down to 64 MB. An average hides skew: a hot key still lands in one partition, so check the largest one too.
      </p>
    </>
  );
}

type Practice = { worker: string; station: "N" | "S"; fare: number; rider: string };
const q = (worker: string, ...rides: [Practice["station"], number, string][]) => rides.map(([station, fare, rider]) => ({ worker, station, fare, rider }));
const PRACTICE: Practice[] = [...q("q1", ["N", 10, "a"], ["N", 20, "b"], ["S", 30, "c"]), ...q("q2", ["N", 30, "a"], ["S", 10, "c"], ["S", 20, "d"])];

export const PracticeRides = () => (
  <Rows
    caption="Practice rides, split between two workers"
    rows={["q1", "q2"].map((w) => ({ worker: w, "rides (station, fare in cents, rider)": PRACTICE.filter((r) => r.worker === w).map((r) => `(${r.station}, ${r.fare}, ${r.rider})`).join(", ") }))}
  />
);

const stations = ["N", "S"] as const;
const of = (station: string, worker?: string) => PRACTICE.filter((r) => r.station === station && (!worker || r.worker === worker));
const sum = (rides: Practice[]) => rides.reduce((total, r) => total + r.fare, 0);
const riders = (rides: Practice[]) => [...new Set(rides.map((r) => r.rider))].sort();

export function PracticeAnswer({ only }: { only: 1 | 2 | 3 | 4 }) {
  if (only === 1) {
    const lines = new Set(PRACTICE.map((r) => `${r.worker} ${r.station}`)).size;
    return (
      <p>
        {PRACTICE.length} ride rows cross when every row is sent, and {lines} sub-totals when each worker adds its own first: N and S on each of the two workers.
      </p>
    );
  }
  if (only === 2) {
    const mean = (rides: Practice[]) => sum(rides) / rides.length;
    const mid = (station: string) => (mean(of(station, "q1")) + mean(of(station, "q2"))) / 2;
    return (
      <>
        <p>{stations.map((s) => `${s}: sum ${sum(of(s))}, average ${mean(of(s))}`).join(". ")}.</p>
        <p>
          Averaging the two partition averages gives the wrong answer: N gets {mid("N")} and S gets {mid("S")}. Carry sum and count to the last step.
        </p>
      </>
    );
  }
  if (only === 3) {
    const per = (s: string) => riders(of(s, "q1")).length + riders(of(s, "q2")).length;
    return (
      <p>
        N has {riders(of("N")).length} riders ({riders(of("N")).join(", ")}), S has {riders(of("S")).length} ({riders(of("S")).join(", ")}). Adding the per-partition counts gives {per("N")} for N and {per("S")} for S, because one rider appears on both workers.
      </p>
    );
  }
  return (
    <p>
      No merge step is needed across partitions, as long as the engine knows that the files are split by station. If it does not know, it still shuffles: read the plan to see which happened.
    </p>
  );
}
