"use client";

// The sheet's columns move to the table their key names. One drawing for desk and phone.
import { Chip } from "@/components/proto/readouts/chip";
import { threadPath } from "@/components/proto/thread/geometry";
import { useStep } from "@/player/provider";
import "./stage.css";

const SHEET = ["ride_id", "member_id", "member_email", "member_name", "plan_id", "plan_name", "plan_monthly_fee", "bike_id", "bike_type", "start_station_id", "start_station_name", "start_zone_id", "start_zone", "end_station_id", "end_station_name", "end_zone_id", "end_zone", "started_at", "ended_at", "fare"];
const RIDES = ["ride_id", "member_id", "bike_id", "start_station_id", "end_station_id", "started_at", "ended_at", "fare"];
// End station name and zone are the same facts as the start ones, so they join the same rows.
const MERGED = ["end_station_name", "end_zone_id", "end_zone"];

const W = 140;
const PITCH = 18;
const HEAD = 16;
const X = [0, 200] as const;

type Table = { name: string; x: number; y: number; from: number; columns: [key: string, label: string][] };
/** `from`: the first step the table is on screen. A column's key is the sheet column that moves there, or its own. */
const TABLES: Table[] = [
  { name: "members", x: X[0], y: 118, from: 2, columns: [["members.member_id", "member_id"], ["member_email", "email"], ["member_name", "name"], ["plan_id", "plan_id"]] },
  { name: "plans", x: X[1], y: 118, from: 2, columns: [["plans.plan_id", "plan_id"], ["plan_name", "name"], ["plan_monthly_fee", "monthly_fee"]] },
  { name: "bikes", x: X[0], y: 218, from: 3, columns: [["bikes.bike_id", "bike_id"], ["bike_type", "bike_type"]] },
  { name: "stations", x: X[0], y: 282, from: 1, columns: [["stations.station_id", "station_id"], ["start_station_name", "name"], ["start_zone_id", "zone_id"]] },
  { name: "zones", x: X[1], y: 282, from: 1, columns: [["zones.zone_id", "zone_id"], ["start_zone", "name"]] },
  { name: "dim_station", x: 100, y: 394, from: 4, columns: [["dim.station_id", "station_id"], ["dim.name", "name"], ["dim.zone_id", "zone_id"], ["dim.zone_name", "zone_name"], ["dim.in_source", "in_source"]] },
];
const REFERENCES = ["member_id", "bike_id", "start_station_id", "end_station_id", "plan_id", "start_zone_id"];

const bottom = (t: Table) => t.y + HEAD + t.columns.length * PITCH;
const table = (name: string) => TABLES.find((t) => t.name === name)!;
const rowY = (name: string, row: number) => table(name).y + HEAD + row * PITCH + 8;
// member -> plan, station -> zone: side by side, so a thread crosses only the gap.
const JOINS = [
  { from: 2, d: threadPath({ x: W, y: rowY("members", 3) }, { x: X[1], y: rowY("plans", 0) }, rowY("plans", 0), "x") },
  { from: 1, d: threadPath({ x: W, y: rowY("stations", 2) }, { x: X[1], y: rowY("zones", 0) }, rowY("zones", 0), "x") },
];
// The load job reads stations and zones and writes dim_station.
const COPIES = [[70, 150], [270, 190]].map(([from, to]) => {
  const source = from < 170 ? "stations" : "zones";
  return threadPath({ x: from, y: bottom(table(source)) }, { x: to, y: table("dim_station").y }, to, "y");
});

type Chip = { key: string; label: string; table: string; x: number; y: number; shown: boolean };

function chips(step: number): Chip[] {
  const moved = new Map<string, Chip>();
  for (const t of TABLES) {
    t.columns.forEach(([key, label], row) => {
      if (step >= t.from) moved.set(key, { key, label, table: t.name, x: t.x, y: t.y + HEAD + row * PITCH, shown: true });
    });
  }
  const left = SHEET.filter((c) => !moved.has(c) && !(step >= 1 && MERGED.includes(c)));
  const half = Math.ceil(left.length / 2);
  const sheet = SHEET.map((column): Chip => {
    const at = moved.get(column);
    if (at) return at;
    // A merged copy fades into the row it repeats.
    if (step >= 1 && MERGED.includes(column)) {
      const into = moved.get(column === "end_station_name" ? "start_station_name" : column === "end_zone_id" ? "start_zone_id" : "start_zone")!;
      return { ...into, key: column, label: column, table: "merged", shown: false };
    }
    const i = left.indexOf(column);
    const name = step >= 3 && RIDES.includes(column) ? "rides" : "ride_sheet";
    return { key: column, label: column, table: name, x: X[i < half ? 0 : 1], y: HEAD + (i % half) * PITCH, shown: true };
  });
  // Keys a new table adds for itself, and the columns of the copy.
  const added = [...moved.values()].filter((c) => !SHEET.includes(c.key));
  return [...sheet, ...added];
}

export function NormalizationStage() {
  const current = useStep();
  const step = current ? current.index + 1 : 0;
  // The player's first step is the first move; before it the sheet is whole.
  const state = Math.min(step, 4);
  const all = chips(state);
  const heads = [
    { name: state >= 3 ? "rides" : "ride_sheet", x: 0, y: 0, width: 340 },
    ...TABLES.filter((t) => state >= t.from).map((t) => ({ name: t.name, x: t.x, y: t.y, width: W })),
  ];
  const label = heads.map((h) => `${h.name}: ${all.filter((c) => c.shown && c.table === h.name).map((c) => c.label).join(", ")}`).join(". ");

  return (
    <div className="split-stage">
      <svg viewBox="-1 0 342 502" role="img" aria-label={label}>
        {JOINS.filter((j) => state >= j.from).map((j) => <path key={j.d} d={j.d} />)}
        {state >= 4 && COPIES.map((d) => <path key={d} d={d} data-copy />)}
        {state >= 4 && <text x={0} y={390} className="note">load job copies</text>}
        {heads.map((h) => <text key={h.name} x={h.x} y={h.y + 11} className="head">{h.name}</text>)}
        {all.map((c) => (
          <g key={c.key} data-col={c.key} data-table={c.table} data-ref={(c.table !== "ride_sheet" && REFERENCES.includes(c.key)) || undefined}
            style={{ transform: `translate(${c.x}px, ${c.y}px)`, opacity: c.shown ? 1 : 0 }}>
            <rect width={W} height={16} rx={4} />
            <text x={6} y={11.5}>{c.label}</text>
          </g>
        ))}
      </svg>
      <p className="legend">Tinted: points at a row in another table.</p>
    </div>
  );
}
