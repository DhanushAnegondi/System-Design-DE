// The captured PostgreSQL run (scripts/capture_patterns.py b4): eight rows through the four steps.
// Every row, count and amount here is read from the capture.
import { sceneTrace, type Frame, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/b4.json";

export { capture };

export type Cell = string | number | null;
export const rowsOf = (rows: unknown) => rows as Cell[][];

/** The eight rows as the run's schema typed them in. */
export const RAW = [...capture.sql["001_schema.sql"].matchAll(/\((\d), '[\d-]+', '(r\d)', '([^']*)', '([^']*)'\)/g)].map(
  ([, row, ride, station, fare]) => ({ row: Number(row), ride, station, fare }),
);

const { main } = capture;
export const [raw, rejected, passed, repeats, , accepted] = main.counts[0];
export const rejects = rowsOf(main.after.rejects);
export const totals = rowsOf(main.day_totals);
export const [rowsIn, moneyIn, rowsOut, moneyOut] = rowsOf(main.join)[0];

const rides = (n: Cell) => `${n} ${n === 1 ? "ride" : "rides"}`;
const sum = totals.reduce((all, t) => all + Number(t[3]), 0).toFixed(2);
const totalRides = totals.reduce((all, t) => all + Number(t[2]), 0);
const rawLine = (r: (typeof RAW)[number]) => `row ${r.row}: ${r.ride} "${r.station}" "${r.fare}"`;
const acceptedRows = rowsOf(main.accepted);
const rejectedNos = new Set(rejects.map((r) => r[0]));
// A repeat is a passed row whose ride was already seen.
const passedRows = RAW.filter((r) => !rejectedNos.has(r.row));
const repeated = passedRows.filter((r, i) => passedRows.findIndex((o) => o.ride === r.ride) < i);

type Box = { title: string; lines: string[] };
export type StepFrame = Frame & { counts: readonly (number | null)[]; boxes: [Box, Box] };

export const COUNT_LABELS = ["raw", "passed", "accepted", "joined", "totals"] as const;
const counts = [raw, passed, accepted, Number(rowsOut), totals.length];
const upTo = (n: number) => counts.map((c, i) => (i <= n ? c : null));

const frame = (n: number, id: string, title: string, text: string, boxes: [Box, Box]): StepFrame => ({ id, title, text, zones: [], at: {}, counts: upTo(n), boxes });

const frames: StepFrame[] = [
  frame(0, "ready", "", "", [
    { title: "Raw rows 1 to 4", lines: RAW.slice(0, 4).map(rawLine) },
    { title: "Raw rows 5 to 8", lines: RAW.slice(4).map(rawLine) },
  ]),
  frame(1, "validate", `Validate: ${rejected} set aside`, `Each keeps a reason. ${raw} = ${rejected} rejected + ${passed} passed.`, [
    { title: `Passed (${passed})`, lines: passedRows.map(rawLine) },
    { title: `Rejected (${rejected})`, lines: rejects.map(([row, , reason]) => `row ${row}: ${reason}`) },
  ]),
  frame(2, "clean", "Clean, then drop the repeat", `One spelling per station. ${accepted} rides are accepted.`, [
    { title: `Accepted (${accepted})`, lines: acceptedRows.map((r) => r.join(" ")) },
    { title: `Repeat removed (${repeats})`, lines: repeated.map((r) => `row ${r.row}: ${r.ride} again`) },
  ]),
  frame(3, "join", "Join: nothing is lost", `${rowsOut} rides and ${moneyOut} come out, as they went in.`, [
    { title: `Joined (${rowsOut})`, lines: rowsOf(main.joined).map((r) => r.join(" ")) },
    { title: "Check", lines: [`rows: ${rowsIn} in, ${rowsOut} out`, `money: ${moneyIn} in, ${moneyOut} out`] },
  ]),
  frame(4, "aggregate", "Total by station", `The totals add back to ${totalRides} rides and ${sum}.`, [
    { title: `Totals (${totals.length})`, lines: totals.map(([, name, n, revenue]) => `${name}: ${rides(n)}, ${revenue}`) },
    { title: "Check", lines: [`rides: ${totalRides} of ${accepted} accepted`, `money: ${sum} of ${moneyIn}`] },
  ]),
];

export const scene: Scene & { frames: StepFrame[] } = {
  id: "transformation-layers",
  name: "Transformation steps",
  note: "",
  items: [],
  frames,
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "Four steps" }] };
