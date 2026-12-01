// One idea as a small flow: the same readings are read twice, for two different needs.
import { Board, BoardArrow, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";

const width = 280;
const height = 150;

function panel(x: number, y: number, label: string, rows: readonly string[]): BoardProps["panels"][number] {
  const content = <HeaderBox width={width} height={height} title={[label]}>{lines(rows)}</HeaderBox>;
  return { id: label, label, x, y, width, height, content };
}

const paths = [
  { id: "alert", points: [[290, 220], [710, 135]], label: { text: "minutes", at: [500, 150] } },
  { id: "history", points: [[290, 240], [710, 325]], label: { text: "hourly", at: [500, 322] } },
] as const;

const stored = ["sensor, boot, number,", "when it was measured,", "when it arrived"];

// The stacked arrows only run downwards one after another, so a phone gets its own fork.
const lines = (rows: readonly string[]) => rows.map((line, i) => <text key={line} x={12} y={80 + i * 22}>{line}</text>);
const fork = (
  <>
    <HeaderBox width={320} height={140} title={["Stored readings"]}>{lines(stored)}</HeaderBox>
    <BoardArrow points={[[100, 140], [77, 204]]} axis="y" label={{ text: "minutes", at: [76, 170], anchor: "end" }} />
    <BoardArrow points={[[220, 140], [243, 204]]} axis="y" label={{ text: "hourly", at: [244, 170], anchor: "start" }} />
    <g transform="translate(0 204)">
      <HeaderBox width={154} height={140} title={["Live alert"]}>{lines(["5 minute", "average high:", "warns staff"])}</HeaderBox>
    </g>
    <g transform="translate(166 204)">
      <HeaderBox width={154} height={140} title={["Hourly history"]}>{lines(["resend once,", "late added,", "gap visible"])}</HeaderBox>
    </g>
  </>
);

export const pathBoards: [BoardDeckProps["boards"][number]] = [
  {
    id: "paths", label: "Two paths", caption: "One stored stream of readings, read twice: fast for alerts, careful for history.",
    content: (
      <Board title="One stream, two readers" height={420} wires={paths} description="Every delivered reading is stored, resends included. A live path watches 5 minute averages and warns staff. A history path builds hourly rows that count a resend once and take in late readings." panels={[
        { ...panel(10, 155, "Stored readings", stored), phone: { width: 320, height: 344, content: fork } },
        { ...panel(710, 60, "Live alert", ["average over 5 minutes", "above the limit", "warns staff"]), phone: null },
        { ...panel(710, 250, "Hourly history", ["a resend counted once", "a late reading added", "a gap stays visible"]), phone: null },
      ]} />
    ),
  },
];
