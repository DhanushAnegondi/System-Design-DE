import type { ReactNode } from "react";
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { ProductionBoard } from "@/components/preview/production-board";
import { restated } from "@/content/arch/late-data-into-closed-partitions";
import { capture, DAYS, rawCount, short, shown } from "./scenes";

const width = 288;
const [left, middle, right] = [20, 356, 692];

function panel(x: number, label: string, children: ReactNode, nextLabel?: string): BoardProps["panels"][number] {
  return {
    id: label, label, x, y: 64, width, height: 214, nextLabel,
    content: <HeaderBox width={width} height={214} title={[label]}>{children}</HeaderBox>,
  };
}

const Lines = ({ lines, y }: { lines: readonly string[]; y: number }) => lines.map((line, i) => <text key={line} x={12} y={y + i * 20}>{line}</text>);

const wires: BoardProps["wires"] = [
  { id: "in", points: [[308, 152], [356, 152]] },
  { id: "out", points: [[644, 152], [692, 152]] },
];

const { drop, reopen } = capture.rules;
const [day] = DAYS;
const first = reopen.batches[1].daily;
const after = reopen.batches[2];

const late = (
  <Board
    title="A reading from a closed day" height={336}
    description="A job that builds only today's day leaves 07-01 as it was first published. Reopening the day recomputes it from all its raw readings."
    panels={[
      panel(left, "Published 07-01", <Lines y={86} lines={[shown(first, day), "(readings, highest)", "Then batch B3 brings", "a 9.0 reading from 07-01."]} />, "Today only"),
      panel(middle, "Build today only", <Lines y={86} lines={[`07-01: ${shown(drop.batches[2].daily, day)}`, "unchanged, and wrong", `set aside: ${drop.set_aside.join(", ")}`]} />),
      panel(right, "Reopen the day", <Lines y={86} lines={[`07-01: ${shown(after.daily, day)}`, `${rawCount(after.raw_per_day, day)} raw readings`, "recomputed, replaced"]} />),
    ]}
    // Two alternatives: only the stored day leads anywhere.
    wires={wires.slice(0, 1)}
  />
);

const steps = (
  <Board
    title="Reopen: who writes what" height={336}
    description="The raw load job appends unseen readings in one commit. The summary job recomputes the batch's days and replaces them in a second commit."
    panels={[
      panel(left, "Raw load job", <Lines y={86} lines={["skips stored ids", `appends ${after.appended.join(", ")}`, "to readings_raw", "commit 1"]} />, "Read"),
      panel(middle, "Summary job", <Lines y={86} lines={["days of the whole", `batch: ${after.days.map(short).join(", ")}`, "reads all their raw rows"]} />, "Replace"),
      panel(right, "fridge_daily", <Lines y={86} lines={[...DAYS.map((d) => `${short(d)}: ${shown(after.daily, d)}`), "commit 2"]} />),
    ]}
    wires={wires}
  />
);

export const boards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  { id: "late", label: "A late reading", caption: "The question is not whether data is late, but who has already read the number.", content: late },
  { id: "reopen", label: "Reopen a day", caption: "Two commits, in this order, with one writer at a time.", content: steps },
  { id: "restated", label: "After a restatement", caption: "A changed past number is news for everything built from it.", content: <ProductionBoard topic={restated} /> },
];
