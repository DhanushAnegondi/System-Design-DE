// The one idea as a small drawing: one line of the budget for each hop, a copy that joins by position, an outage that is a backlog.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";

const width = 288;

function panel(x: number, label: string, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  const content = (
    <HeaderBox width={width} height={122} title={[label]}>
      {lines.map((line, i) => <text key={line} x={12} y={82 + i * 20}>{line}</text>)}
    </HeaderBox>
  );
  return { id: label, label, x, y: 64, width, height: 122, nextLabel, content };
}

export const oneIdea: BoardDeckProps["boards"][number] = {
  id: "idea",
  label: "One idea",
  caption: "Give each hop its own line of the five minutes, join the first copy by position, and size every outage as a backlog.",
  content: (
    <Board
      title="Budget, join, drain"
      height={224}
      description="First the 300 seconds are split into one line for each of four hops, with a margin. Then the first copy joins the live feed by position, with no gap and no double. Last, every outage is a backlog, and its drain time is the backlog divided by the apply rate minus the arrival rate."
      panels={[
        panel(20, "1. Budget", ["one line of the 300 s", "for each of four hops"], "Then"),
        panel(356, "2. Join", ["copy at one log point;", "the slot keeps every later change"], "Then"),
        panel(692, "3. Drain", ["an outage is a backlog:", "divide it by the net apply rate"]),
      ]}
      wires={[
        { id: "first", points: [[308, 125], [356, 125]] },
        { id: "second", points: [[644, 125], [692, 125]] },
      ]}
    />
  ),
};
