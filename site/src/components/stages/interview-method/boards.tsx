// What the walkthrough's design leaves on paper. Nothing was run; numbers come from ASSUMED and BUDGET.
import { Board, HeaderBox, MiniTable, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { BUDGET, size } from "./scenes";

const n = size();
const num = (v: number) => v.toLocaleString("en-US");
const width = 288;
type Wire = NonNullable<BoardProps["wires"]>[number];

function panel(id: string, x: number, y: number, height: number, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  return {
    id, label: id, x, y, width, height, nextLabel,
    content: (
      <HeaderBox width={width} height={height} title={[id]}>
        {lines.map((line, i) => <text key={line} x={14} y={76 + i * 20}>{line}</text>)}
      </HeaderBox>
    ),
  };
}

// One box on the left that feeds two on the right.
const fork: Wire[] = [{ id: "up", points: [[320, 190], [660, 119]] }, { id: "down", points: [[320, 190], [660, 271]] }];

const paths = (
  <Board
    title="One stream, two paths" height={376}
    description="Sensor readings enter one stream. A rule reads it to alert the store, and a writer stores readings for the nightly report."
    panels={[
      panel("Sensor stream", 32, 130, 120, [`${num(n.fridges)} fridges`, `${num(n.perSecond)} readings a second`], "Both paths read it"),
      panel("Alert path", 660, 60, 118, ["rule on each fridge", "store staff, in 2 min"]),
      panel("Report path", 660, 212, 118, ["stored by reading day", "managers, by 06:00"]),
    ]}
    wires={fork}
  />
);

const total = BUDGET.reduce((sum, [, s]) => sum + s, 0);
const budget = (
  <Board
    title={`Where ${total} seconds go`} height={324}
    description={`The alert deadline split into parts: ${BUDGET.map(([part, s]) => `${part} ${s} seconds`).join(", ")}.`}
    panels={[{
      id: "budget", label: "Alert time budget", x: 356, y: 64, width, height: 220,
      content: (
        <HeaderBox width={width} height={220} title={["Alert path"]}>
          <MiniTable x={12} y={64} widths={[184, 80]} headers={["Part", "Seconds"]}
            rows={BUDGET.map(([part, s]) => ({ cells: [part, s], highlight: part === "spare" }))} />
        </HeaderBox>
      ),
    }]}
  />
);

const late = (
  <Board
    title="A link returns" height={376}
    description="Assume a store buffered while offline for an hour. On reconnect the alert path stays quiet about the past, each reading is upserted into its own day, and that day's report is rebuilt from all its readings."
    panels={[
      panel("One store, 1 hour", 32, 130, 120, [`${num(n.lateAfterAnHour)} buffered readings`, "each has its own time"], "Same readings, two rules"),
      panel("Alert path", 660, 60, 118, ["judge by reading time", "no alert for the past"]),
      panel("Stored readings", 660, 212, 118, ["same key: no second row", "report: rebuild full day"]),
    ]}
    wires={fork}
  />
);

export const methodBoards: BoardDeckProps["boards"] = [
  { id: "paths", label: "Two paths", caption: "The deadlines, not the tools, draw the fork.", content: paths },
  { id: "budget", label: "Time budget", caption: "The spare line is what a tighter deadline spends first.", content: budget },
  { id: "late", label: "Late hour", caption: "Late data is two questions: what to say now, and what to keep.", content: late },
];
