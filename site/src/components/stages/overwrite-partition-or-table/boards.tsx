import type { ReactNode } from "react";
import { Board, HeaderBox, MiniTable, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { after, before, capture, rowsOf, total } from "./scenes";

const width = 288;
const [left, middle, right] = [20, 356, 692];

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

const twice = capture.filter_twice[1];

const reruns = (
  <Board
    title="The same input, run twice" height={336}
    description="The summary job sends one day's two rows twice. Appending leaves four rows; replacing the day leaves two."
    panels={[
      panel(left, "Summary job", <Lines y={86} lines={["input for 07-02:", ...rowsOf(twice.rows).map((r) => `${r[1]} ${r[2]}`), "then runs it again"]} />, "Write"),
      panel(middle, "append", <>
        <Lines y={86} lines={[`${capture.append_twice.rows.length} rows`, "A 24 twice, B 24 twice", "readings total 96"]} />
      </>),
      panel(right, "overwrite day = 07-02", <Lines y={86} lines={[`${twice.rows.length} rows`, "A 24 once, B 24 once", `readings total ${twice.total}`]} />),
    ]}
    // append and overwrite are alternatives: no thread between them.
    wires={wires.slice(0, 1)}
  />
);

const swap = (
  <Board
    title="What a reader sees during the swap" height={336}
    description="Until the catalog pointer moves, a second reader gets the old rows. After it, the new rows."
    panels={[
      panel(left, "Before the commit", <Lines y={86} lines={["new files written", "reader gets", `${before.length} rows, ${total(before)} readings`]} />, "Commit"),
      panel(middle, "Catalog commit", <Lines y={86} lines={["the summary job asks", "the catalog to move", `the pointer: ${capture.pointer_swap.pointer_updates} update`]} />, "Read"),
      panel(right, "After the commit", <Lines y={86} lines={["same reader code", `${after.length} rows, ${total(after)} readings`]} />),
    ]}
    wires={wires}
  />
);

const guard = (
  <Board
    title="An older input arrives" height={336}
    description="The loader reads the day's rows first and compares input revisions before it writes."
    panels={[
      panel(left, "Stored day", <Lines y={86} lines={["07-02", "input revision 2"]} />, "Read"),
      panel(middle, "Loader compares", <Lines y={86} lines={["lower revision: refuse", "same, same rows: skip", "same, other rows: refuse", "higher: overwrite"]} />, "Answer"),
      panel(right, "Answers", <MiniTable x={12} y={68} widths={[96, 168]} headers={["Sent", "Answer"]}
        rows={[
          { cells: ["revision 1", capture.guard.older_guarded.result] },
          { cells: ["2 again", capture.guard.same_same.result] },
          { cells: ["2, changed", capture.guard.same_other.result] },
        ]} />),
    ]}
    wires={wires}
  />
);

export const overwriteBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  { id: "twice", label: "Run twice", caption: "A rerun leaves the same rows only because the write replaces what the first run wrote.", content: reruns },
  { id: "swap", label: "During the swap", caption: "The change becomes visible in one step, not row by row.", content: swap },
  { id: "older", label: "Older input", caption: "Replacing a day says nothing about which input is newer, so the loader has to.", content: guard },
];
