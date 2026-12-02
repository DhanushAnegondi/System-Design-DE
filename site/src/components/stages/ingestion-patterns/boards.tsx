// The ride's story, drawn once so every method on the page is asked about the same five moments.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { SIMULATED } from "@/components/proto/readouts/simulated";

const width = 288;

function panel(id: string, x: number, label: string, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  return {
    id, label, x, y: 64, width, height: 132, nextLabel,
    content: (
      <HeaderBox width={width} height={132} title={[label]}>
        {lines.map((line, i) => <text key={line} x={12} y={78 + i * 21}>{line}</text>)}
      </HeaderBox>
    ),
  };
}

const story = (
  <Board
    title="One ride, two pickups" height={244} footnote={SIMULATED}
    description="The 09:00 pickup copies ride r7 with fare 4.00. At 09:10 the fare is corrected to 3.00, at 09:20 the ride is deleted, and at 09:30 ride r8 is added with fare 2.50. The next pickup runs at 10:00."
    panels={[
      panel("first", 20, "09:00 pickup", ["copies ride r7", "fare 4.00"], "time passes"),
      panel("between", 356, "In between", ["09:10 r7 fare now 3.00", "09:20 r7 deleted", "09:30 r8 added, 2.50"], "next pickup"),
      panel("next", 692, "10:00 pickup", ["What does each", "method know about", "r7 and r8?"]),
    ]}
    wires={[
      { id: "pass", points: [[308, 130], [356, 130]] },
      { id: "next", points: [[644, 130], [692, 130]] },
    ]}
  />
);

export const storyBoard: BoardDeckProps["boards"][number] = {
  id: "story", label: "One ride", caption: "The source moves on between two pickups, and the methods differ in what they can tell you about it.", content: story,
};
