// Two ideas as small panels: what the sort key and a merge do to one read, and what a rollup keeps and drops.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { perRow } from "./data";
import { capture, n, read } from "./scenes";

const width = 270;
const [left, middle, right] = [10, 365, 720];

function panel(x: number, label: string, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  const height = 168;
  const content = (
    <HeaderBox width={width} height={height} title={[label]}>
      {lines.map((line, i) => <text key={line} x={12} y={80 + i * 22}>{line}</text>)}
    </HeaderBox>
  );
  return { id: label, label, x, y: 64, width, height, nextLabel, content };
}

const flow = [
  { id: "merge", points: [[280, 148], [365, 148]] },
  { id: "read", points: [[635, 148], [720, 148]] },
] as const;

const week = { before: read("before", "station_week"), after: read("after", "station_week") };
const hour = { before: read("before", "hour_all"), after: read("after", "hour_all") };
const roll = capture.rollup;
const hourKeys = roll.keys[1];

// The first board is the default one: it shows that one merge helps one read and hurts another.
export const olapBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "merge-and-reads", label: "A merge and two reads", caption: "A merge makes a station's rows one run, and makes one part span the week, so a filter on time alone can skip no part.",
    content: (
      <Board title="A merge and two reads" height={280} wires={flow} description={`Before the merge, station 12's week read ${n(week.before.rows)} rows and one hour of every station ${n(hour.before.rows)}. After it, ${n(week.after.rows)} and ${n(hour.after.rows)}.`} panels={[
        panel(left, "Eight parts", [`${capture.before.parts.length} sorted parts`, `${week.before.allGranules} granules`, "one per insert"], "Merge"),
        panel(middle, "One part", [`${n(capture.data.rides)} rows`, `${week.after.allGranules} granules`, "spans the whole week"], "Read"),
        panel(right, "Rows read", [`station 12, week: ${n(week.before.rows)} → ${n(week.after.rows)}`, `one hour, all: ${n(hour.before.rows)} → ${n(hour.after.rows)}`]),
      ]} />
    ),
  },
  {
    id: "rollup-keeps", label: "What a rollup keeps", caption: "A rollup stores one row per key and grain. The fewer events share a key, the less it saves.",
    content: (
      <Board title="What a rollup keeps" height={280} description={`${n(capture.data.rides)} rides become ${n(hourKeys)} rows by station and hour, ${perRow(hourKeys)} rides a row. The single rides are not in the rollup.`} panels={[
        panel(left, "Raw rides", [`${n(capture.data.rides)} rows`, "every ride, every column"]),
        panel(middle, "By station and hour", [`${n(hourKeys)} rows`, `${perRow(hourKeys)} rides a row`]),
        panel(right, "Gone from the rollup", ["single rides", "columns not in the key"]),
      ]} />
    ),
  },
];
