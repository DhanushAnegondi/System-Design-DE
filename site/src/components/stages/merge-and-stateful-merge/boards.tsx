import type { ReactNode } from "react";
import { Board, HeaderBox, MiniTable, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { capture, held, hit, outcomes, rowsOf, undone } from "./scenes";

const width = 288;
const [left, middle, right] = [20, 356, 692];
const { deletes, recovery } = capture;

function panel(x: number, label: string, children: ReactNode, nextLabel?: string): BoardProps["panels"][number] {
  return {
    id: label, label, x, y: 64, width, height: 214, nextLabel,
    content: <HeaderBox width={width} height={214} title={[label]}>{children}</HeaderBox>,
  };
}

const Lines = ({ lines, y }: { lines: readonly string[]; y: number }) => lines.map((line, i) => <text key={line} x={12} y={y + i * 20}>{line}</text>);

const wires = [
  { id: "first", points: [[308, 152], [356, 152]] },
  { id: "second", points: [[644, 152], [692, 152]] },
] as const;

const versions = (
  <Board
    title="One candidate per key, one rule" height={336}
    description="The job first reduces the batch to one candidate per store and product and marks the rest superseded or duplicate. Only that candidate is compared with the stored version, and it gets exactly one outcome."
    panels={[
      panel(left, "Batch reduced", <Lines y={86} lines={["disagreeing tie: reject all", "one per store and product", "highest version wins", "rest: superseded, duplicate"]} />, "Compare"),
      panel(middle, "Merge job", <Lines y={86} lines={["new key or higher version", "same version, same content", "same version, other content", "lower version"]} />, "Outcome"),
      panel(right, "Outcome", <>
        <Lines y={86} lines={["applied", "duplicate", "conflict", "stale"]} />
        <Lines y={180} lines={["Only applied changes stock."]} />
      </>),
    ]}
    wires={wires}
  />
);

const lateRow = (r: typeof deletes.marked) => [outcomes(r.late_upsert), held(rowsOf(r.row)[0])];

const late = (
  <Board
    title="A delete, then a late upsert" height={336}
    description="Milk in store S2 is deleted at version 3; an upsert at version 2 arrives afterwards."
    panels={[
      panel(left, "Merge job", <Lines y={86} lines={["delete S2 milk, v3", "then", "upsert 8, v2"]} />, "Write"),
      panel(middle, "Row kept, marked", <Lines y={86} lines={[`late upsert: ${lateRow(deletes.marked)[0]}`, "row stays:", lateRow(deletes.marked)[1]]} />),
      panel(right, "Row removed", <Lines y={86} lines={[`late upsert: ${lateRow(deletes.removed)[0]}`, "row is back:", lateRow(deletes.removed)[1]]} />),
    ]}
    // marked and removed are alternative designs: no thread between them.
    wires={wires.slice(0, 1)}
  />
);

const pairs = (rows: unknown) => hit(rows).map((r) => ({ cells: [`${r[0]} ${r[1]}`, r[2] as number, r[3] as number] }));
const columns = { x: 12, y: 68, widths: [136, 56, 72], headers: ["Row", "Qty", "Version"] };

const undo = (
  <Board
    title="Undo one bad run" height={336}
    description="Applies are paused, the newest runs are undone through the bad one, then the kept batches are applied again."
    panels={[
      panel(left, "After the bad run", <>
        <MiniTable {...columns} rows={pairs(recovery.after_bad_run)} />
        <Lines y={180} lines={["Cases written as bottles."]} />
      </>, "Undo"),
      panel(middle, "Undo job", <>
        <Lines y={86} lines={["newest first:", undone]} />
        <MiniTable {...columns} y={112} rows={pairs(recovery.restored)} />
      </>, "Reapply"),
      panel(right, "After reapply", <>
        <MiniTable {...columns} rows={pairs(recovery.final)} />
        <Lines y={180} lines={["Fixed code, first order."]} />
      </>),
    ]}
    wires={wires}
  />
);

export const mergeBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  { id: "versions", label: "By version", caption: "One candidate per key, then its version, not the arrival order, decides what is current.", content: versions },
  { id: "late", label: "Late upsert", caption: "A removed row forgets its version, and the old change walks back in.", content: late },
  { id: "undo", label: "Undo a run", caption: "Undo works because each run saved what it overwrote.", content: undo },
];
