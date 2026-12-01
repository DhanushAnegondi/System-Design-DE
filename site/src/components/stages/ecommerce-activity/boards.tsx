// One idea as a small drawing: shopper events are read twice, and money comes from somewhere else.
import { Board, BoardArrow, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";

const width = 280;
const height = 130;

const lines = (rows: readonly string[]) => rows.map((line, i) => <text key={line} x={12} y={80 + i * 22}>{line}</text>);

function panel(x: number, y: number, label: string, rows: readonly string[]): BoardProps["panels"][number] {
  const content = <HeaderBox width={width} height={height} title={[label]}>{lines(rows)}</HeaderBox>;
  return { id: label, label, x, y, width, height, content };
}

const paths = [
  { id: "live", points: [[290, 120], [710, 75]], label: { text: "by the minute", at: [500, 80] } },
  { id: "daily", points: [[290, 140], [710, 225]], label: { text: "by the day", at: [500, 212] } },
] as const;

const events = ["viewed, added,", "started checkout,", "saw confirmation"];
const orders = ["orders and revenue"];

// The stacked arrows only run downwards one after another, so a phone gets its own fork.
const fork = (
  <>
    <HeaderBox width={320} height={140} title={["Shopper events"]}>{lines(events)}</HeaderBox>
    <BoardArrow points={[[100, 140], [77, 204]]} axis="y" label={{ text: "by the minute", at: [76, 170], anchor: "end" }} />
    <BoardArrow points={[[220, 140], [243, 204]]} axis="y" label={{ text: "by the day", at: [244, 170], anchor: "start" }} />
    <g transform="translate(0 204)">
      <HeaderBox width={154} height={120} title={["Live number"]}>{lines(["quick and", "approximate"])}</HeaderBox>
    </g>
    <g transform="translate(166 204)">
      <HeaderBox width={154} height={120} title={["Daily number"]}>{lines(["from kept", "copies"])}</HeaderBox>
    </g>
    <g transform="translate(0 344)">
      <HeaderBox width={320} height={96} title={["Order database"]}>{lines(orders)}</HeaderBox>
    </g>
  </>
);

export const pathBoards: [BoardDeckProps["boards"][number]] = [
  {
    id: "paths", label: "Two paths", caption: "Shopper events are read twice. Orders are read from their own database.",
    content: (
      <Board title="Two paths and the money" height={460} wires={paths} description="Shopper events feed a live number by the minute, quick and approximate, and a daily number rebuilt from kept copies. Orders and revenue come from the shop's order database, not from events." panels={[
        { ...panel(10, 75, "Shopper events", events), phone: { width: 320, height: 440, content: fork } },
        { ...panel(710, 10, "Live number", ["checkout trouble,", "quick and approximate"]), phone: null },
        { ...panel(710, 170, "Daily number", ["visits per step,", "from kept copies"]), phone: null },
        { ...panel(10, 320, "Order database", orders), phone: null },
      ]} />
    ),
  },
];
