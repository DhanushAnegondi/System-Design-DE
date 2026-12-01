// The captured PostgreSQL run (scripts/capture_patterns.py p02): copy, mask, join, crash and read, one step each.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/p02.json";

export { capture };
export const short = (token: string) => `${token.slice(0, 8)}…`;

const { s1, s2, s4, s5, s6, s7, s8 } = capture;
const ticketIds = s1.masked.tickets.rows.map((r) => String(r[0]));
/** One fact per ticket: the rider its token found. */
const joined = (matches: string[][]) =>
  ticketIds.map((t) => {
    const rider = matches.find((m) => m[0] === t)?.[1];
    return { id: t, value: rider ?? "none", said: rider ?? "no rider" };
  });
const fact = (id: string, value: string | number, said = String(value)) => ({ id, value: String(value), said });

export type Fact = ReturnType<typeof fact>;
export const STEPS: { title: string; text: string; facts: Fact[] }[] = [
  {
    title: "Copy as-is",
    text: "Every rider arrives with every column.",
    facts: [fact("riders", s1.asis.row_count), fact("columns", s1.asis.columns.length)],
  },
  {
    title: "Copy and mask",
    text: "The query on the source hands over masked rows only.",
    facts: [fact("riders", s1.masked.riders.row_count), fact("tickets", s1.masked.tickets.row_count)],
  },
  { title: "Join by token", text: "Each ticket looks for a rider with the same token.", facts: joined(s2.matches) },
  { title: "New key, riders only", text: "The riders are reloaded with a second key.", facts: joined(s4.riders_new_key) },
  { title: "New key for tickets too", text: "Now both sides use the second key.", facts: joined(s4.tickets_too) },
  {
    title: "A ticket arrives mid-run",
    text: `${s5.added} is committed between the two reads.`,
    facts: [fact("this", s5.this_run.join(","), s5.this_run.join(", ")), fact("next", s5.next_run.join(","), s5.next_run.join(", "))],
  },
  {
    title: "Close before commit",
    text: "Rider u01's zone in the copy, before, during and after.",
    facts: [fact("before", s6.before.u01), fact("inside", s6.inside.u01), fact("after", s6.after_crash.u01), fact("rerun", s6.rerun.u01)],
  },
  {
    title: "The source grows a column",
    text: "The column national_id is added to the source riders.",
    facts: [fact("asis", s7.asis.sqlstate, `error ${s7.asis.sqlstate}`), fact("masked", s7.masked_columns.length, `${s7.masked_columns.length} columns`)],
  },
  {
    title: "Read through the view",
    text: "The analyst role asks for the view, then for the table.",
    facts: [fact("view", s8.view.row_count, `${s8.view.row_count} rows`), fact("table", s8.table.sqlstate, "permission denied")],
  },
];

export const NAMES: Record<string, string> = {
  riders: "riders copied", columns: "columns each", tickets: "tickets copied", this: "this run", next: "next run",
  before: "before", inside: "open transaction", after: "after the crash", rerun: "next run", asis: "as-is job", masked: "masked job",
  view: "view", table: "table under it",
};

export const scene: Scene = {
  id: "replication-with-transformation",
  name: "Nine moments",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...STEPS.map((s, i) => ({ id: `step-${i + 1}`, title: s.title, text: s.text, zones: [], at: {} })),
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "The runs" }] };
