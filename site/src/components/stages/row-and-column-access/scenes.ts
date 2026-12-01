// Five rides and who reads them, one reader at a time. Which rides come back is read from the PostgreSQL capture;
// the five rides are the fixed input the run loaded.
import capture from "@/generated/patterns/p23.json";
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

export const RIDES = [...capture.sql["001_schema.sql"].matchAll(/\('(z\d)', '(r\d)', '[\d-]+', '[^']+', (\d+),/g)].map(([, zone, id, fare]) => ({ id, zone, fare }));

export const MOMENTS = [
  { title: "The rule meets one row", text: "The manager's role may select, and the policy keeps r1 because its zone is the request zone z1." },
  { title: "Then every row", text: "r4 and r5 are in z2, so they are hidden: no error, just three rides." },
  { title: "An analyst, another rule", text: "Ana's policy looks up the zones listed for her, and her list holds z1." },
  { title: "The owner's view shows all five", text: "A view uses its owner's rights by default, and this owner is not stopped, so the z1 manager gets every ride." },
  { title: "The report job sees all five on purpose", text: "Its role bypasses row policies, and it may read neither fare nor email." },
  { title: "The view repaired", text: "With security_invoker on and the columns granted, the manager's own rule applies: three rides, no email." },
] as const;

type Reader = { who: string; rule: string; ids: string[]; fare: boolean };

const all = capture.request.before_row_security;
const manager = { who: "Zone manager, z1", rule: "zone = z1", ids: capture.request.z1, fare: true };

/** What the reader at step `index` (1 to 6) asks with, and gets back. */
export const READERS: Reader[] = [
  { ...manager, ids: capture.request.z1.slice(0, 1) },
  manager,
  { who: "Analyst ana", rule: "listed zones", ids: capture.analyst.before, fare: true },
  { who: "Manager, via view", rule: "owner's rights", ids: all.slice(0, capture.view.api_definer), fare: true },
  { who: "Report job", rule: "BYPASSRLS", ids: all.slice(0, capture.bypass.report), fare: false },
  { who: "Manager, via view", rule: "security_invoker", ids: capture.request.z1.slice(0, capture.view.api_invoker), fare: true },
];

export type Zone = "who" | "table" | "result";
/** `live` marks what this step returned; `hidden` a ride the reader does not get. */
export type Chip = { zone: Zone; label: string; live?: boolean; hidden?: boolean; from?: string };

/** Everything on screen after `index` steps. */
export function chips(index: number): Chip[] {
  const reader = index ? READERS[index - 1] : null;
  const who: Chip[] = reader
    ? [{ zone: "who", label: reader.who }, { zone: "who", label: reader.rule, live: true }]
    : [{ zone: "who", label: "nobody yet" }];
  const table: Chip[] = RIDES.map((ride) => ({
    zone: "table",
    label: `${ride.id}  ${ride.zone}`,
    // Step 1 decides r1 only; the others are not decided yet.
    hidden: index > 1 && !reader!.ids.includes(ride.id),
  }));
  const result: Chip[] = reader
    ? RIDES.filter((ride) => reader.ids.includes(ride.id)).map((ride) => ({
        zone: "result",
        label: reader.fare ? `${ride.id}  ${ride.zone}  fare ${ride.fare}` : `${ride.id}  ${ride.zone}`,
        live: true,
        from: ride.id,
      }))
    : [];
  return [...who, ...table, ...result];
}

export const scene: Scene = {
  id: "row-and-column-access",
  name: "Who sees which rides",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...MOMENTS.map((m, i) => ({ id: `moment-${i + 1}`, title: m.title, text: m.text, zones: [], at: {} })),
  ],
};

const base = sceneTrace(scene);
export const trace = {
  ...base,
  phases: [
    { id: "rules", label: "The role's own rule" },
    { id: "around", label: "Who is not stopped" },
  ],
  steps: base.steps.map((step, i) => ({ ...step, phase: i < 3 ? "rules" : "around" })) as typeof base.steps,
};
