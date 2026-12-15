// Two ideas as small panels: a slot that stops confirming holds WAL until a cap drops it, and a sink that takes
// changes at least once but applies each commit once. Every value is the run's (content/claims/b9.md).
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { bytes, capture, n, step, type Slot } from "./scenes";

const width = 270;
const [left, middle, right] = [10, 365, 720];

function panel(x: number, label: string, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  const height = 168;
  const content = (
    <HeaderBox width={width} height={height} title={[label]}>
      {lines.map((line) => <text key={line} x={12} y={80 + lines.indexOf(line) * 22}>{line}</text>)}
    </HeaderBox>
  );
  return { id: label, label, x, y: 64, width, height, nextLabel, content };
}

const flow = [
  { id: "redeliver", points: [[280, 148], [365, 148]] },
  { id: "apply", points: [[635, 148], [720, 148]] },
] as const;

const idle = step("idle").slot as Slot;
const beat = step("heartbeat");
const first = beat.slot_after_first as Slot;
const held = beat.slot as Slot;
const readings = step("stall").readings as Slot[];
const lost = step("stall").slot as Slot;
const [, , , redelivered] = capture.merge.batches;
const appendOnly = capture.merge.append_only;

// The first board is the default one: it shows the trap before the fix.
export const cdcBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "quiet-slot", label: "A quiet slot holds WAL", caption: "A slot keeps every WAL segment after its restart point, even WAL for tables nobody reads, until restart_lsn moves past it.",
    content: (
      <Board title="A quiet slot holds WAL" height={280} description={`Writes to an unpublished table left the slot holding ${bytes(idle.retained_bytes!)}. A heartbeat moved the confirmed position at once; the WAL went once PostgreSQL logged its running transactions, leaving ${bytes(held.retained_bytes!)}. Unread past a 64 MiB cap, the slot was lost.`} panels={[
        panel(left, "Read, but quiet", [`${n(capture.click_rows.idle)} rows elsewhere`, "nothing to confirm", `holds ${bytes(idle.retained_bytes!)}`]),
        panel(middle, "Heartbeat", ["confirms at once:", `still ${bytes(first.retained_bytes!)};`, "after running xacts", `are logged, ${bytes(held.retained_bytes!)}`]),
        panel(right, "Unread, past the cap", [`held ${bytes(readings[2].retained_bytes!)}`, `then ${lost.wal_status}: ${lost.invalidation_reason}`]),
      ]} />
    ),
  },
  {
    id: "merge-once", label: "At least once, merged once", caption: "After a crash before the advance, the same transactions arrive again. A merge that keeps the last commit LSN per key applies each one once.",
    content: (
      <Board title="At least once, merged once" height={280} wires={flow} description={`Kept as they arrived, the streamed changes make ${appendOnly.rows} rows in the raw table, only ${appendOnly.distinct_changes} of them distinct. The merge skipped the ${redelivered.skipped} sent again, because the table already had their commit LSNs.`} panels={[
        panel(left, "Raw table", [`${appendOnly.rows} rows,`, `${appendOnly.distinct_changes} distinct`], "Latest per key"),
        panel(middle, "Latest per key", ["fill each 'u',", "then keep the last", "change per key"], "Merge, then advance"),
        panel(right, "Merge, then advance", ["apply when newer", "than the stored LSN,", `skipped ${redelivered.skipped} resent`]),
      ]} />
    ),
  },
];
