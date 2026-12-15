// Two ideas as small panels: why daily counts do not add, and the store-then-merge design that fixes it.
// The first board's panels are three views of one fact, not steps, so no arrow joins them (AR-8).
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { capture, n } from "./scenes";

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
  { id: "merge", points: [[280, 148], [365, 148]] },
  { id: "estimate", points: [[635, 148], [720, 148]] },
] as const;

const { monday, tuesday, union, summed_days } = capture.small;
const pt = capture.week.weekly.find((w) => w.country === "PT")!;

// The first board is the default one: it shows the trap before it names the fix.
export const hllBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "days-do-not-add", label: "Days do not add", caption: "A rider who comes on two days is one rider, so two daily counts cannot be added.",
    content: (
      <Board title="Days do not add" height={280} description={`Monday had ${monday.exact} riders and Tuesday ${tuesday.exact}. Together they had ${union.exact}, not ${summed_days}.`} panels={[
        panel(left, "Monday", [`${monday.exact} riders`, `${monday.opens} app opens`]),
        panel(middle, "Tuesday", [`${tuesday.exact} riders`, `${tuesday.opens} app opens`]),
        panel(right, "Both days", [`${union.exact} riders, not ${summed_days}:`, `${summed_days - union.exact} came on both`]),
      ]} />
    ),
  },
  {
    id: "store-and-merge", label: "Store, then merge", caption: "Keep one sketch per country and day. Any week or month is a merge of the days in it.",
    content: (
      <Board title="Store, then merge" height={280} wires={flow} description={`Daily sketches are merged by keeping the larger rank in each register, and the merge is estimated. Portugal's week: ${n(pt.ours)}, exact ${n(pt.exact)}.`} panels={[
        panel(left, "Daily sketches", ["one per country", "and day, 16,384", "registers each"], "Merge"),
        panel(middle, "Merge", ["the larger rank", "in each register"], "Estimate"),
        panel(right, "Week estimate", [`Portugal: ${n(pt.ours)},`, `exact ${n(pt.exact)}`]),
      ]} />
    ),
  },
];

