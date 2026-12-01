// The one idea as a small drawing: the decision reads a stored answer, the stream keeps it fresh, a missing answer is a recorded fallback.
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
  caption: "Read a stored answer inside the deadline, keep it fresh from the stream, and record every fallback.",
  content: (
    <Board
      title="Read, keep, record"
      height={224}
      description="First the decision reads the card's and the shop's stored features and never waits for the stream. Then the stream job keeps those features fresh from our own payment events. Last, a missing or old answer becomes a fallback decision that is always recorded."
      panels={[
        panel(20, "1. Read", ["the decision reads a stored", "answer inside 100 ms"], "Then"),
        panel(356, "2. Keep", ["the stream job keeps the", "stored answer fresh"], "Then"),
        panel(692, "3. Record", ["a missing or old answer is", "a recorded fallback"]),
      ]}
      wires={[
        { id: "first", points: [[308, 125], [356, 125]] },
        { id: "second", points: [[644, 125], [692, 125]] },
      ]}
    />
  ),
};
