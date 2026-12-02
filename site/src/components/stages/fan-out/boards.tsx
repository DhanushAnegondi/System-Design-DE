// Three shapes, each one box on the left feeding several on the right.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";

const width = 300;

function panel(label: string, x: number, y: number, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  const height = 90 + lines.length * 22;
  return {
    id: label,
    label,
    x,
    y,
    width,
    height,
    nextLabel,
    content: (
      <HeaderBox width={width} height={height} title={[label]}>
        {lines.map((line, i) => <text key={line} x={12} y={80 + i * 22}>{line}</text>)}
      </HeaderBox>
    ),
  };
}

type Side = [label: string, lines: readonly string[]];

/** `from` on the left, centred on the middle one of `to`. */
function shape(title: string, description: string, from: Side, to: readonly Side[], live: string) {
  const ys = to.map((_, i) => 16 + i * 150);
  const middle = (ys[0] + ys[ys.length - 1] + 134) / 2;
  return (
    <Board
      title={title}
      height={ys[ys.length - 1] + 150}
      description={description}
      panels={[panel(from[0], 40, middle - 67, from[1], live), ...to.map(([label, lines], i) => panel(label, 660, ys[i], lines))]}
      wires={ys.map((y, i) => ({ id: `to-${i}`, points: [[340, middle], [660, y + 67]] as const, axis: "x" as const }))}
    />
  );
}

export const fanOutBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "split", label: "Split all", caption: "Parallel split: every path runs, and a join waits for them.",
    content: shape("Split all", "One list of zones hands each zone to its own worker; all of them run.", ["Zone list", ["north, south, east", "one item each"]], [["North", ["runs"]], ["South", ["runs too"]], ["East", ["runs too"]]], "All of them"),
  },
  {
    id: "choose", label: "Choose one", caption: "Exclusive choice: one question sends a file down one path.",
    content: shape("Choose one", "A file's check sends it to load, to quarantine, or by default to quarantine with a count.", ["Check the file", ["passes? known type?"]], [["Load", ["passes its check"]], ["Quarantine", ["fails its check"]], ["Default", ["no rule fits:", "quarantine, count"]]], "One of them"),
  },
  {
    id: "copy", label: "Copy each", caption: "A topic with a queue each gives every consumer its own copy.",
    content: shape("Copy each", "One message published to a topic arrives in each subscribed queue.", ["SNS topic", ["ride file ready"]], [["Billing queue", ["its own copy"]], ["Map queue", ["its own copy"]], ["Audit queue", ["its own copy"]]], "A copy each"),
  },
];
