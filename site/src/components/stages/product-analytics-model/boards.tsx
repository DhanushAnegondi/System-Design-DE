// The one idea as a small drawing: events become plays, plays become listener-days, and people are counted distinct.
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
  caption: "Pick each grain from the metric: a stream is a play, an active listener is a listener-day, and people are counted distinct.",
  content: (
    <Board
      title="Events, plays, listener-days"
      height={224}
      description="First the app's events are kept once each by event id. Then they are grouped into one row per play, with the local day, the plan version at play time and whether 30 seconds were heard. Last, plays are summed into one row per listener and local day, and people are counted distinct over a period."
      panels={[
        panel(20, "1. Events", ["start, 30 s, end;", "one row per event_id"], "Then"),
        panel(356, "2. Plays", ["stream at 30 s heard,", "local day, plan then"], "Then"),
        panel(692, "3. Listener-days", ["DAU per day; MAU a", "distinct count, not a sum"]),
      ]}
      wires={[
        { id: "first", points: [[308, 125], [356, 125]] },
        { id: "second", points: [[644, 125], [692, 125]] },
      ]}
    />
  ),
};
