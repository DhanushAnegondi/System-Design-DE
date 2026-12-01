// The one idea as a small drawing: write what you expect, find the cause, rank it by who is blocked.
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
  caption: "Write what each pipeline owes, group the late ones by cause, and rank the cause by who is blocked.",
  content: (
    <Board
      title="Expect, find the root, rank"
      height={224}
      description="First a row is written for every period a pipeline owes, before it is due. Then the late periods are grouped to the first late pipeline in each chain. Last, the alert takes the best tier among that pipeline and everything that reads from it."
      panels={[
        panel(20, "1. Expect", ["a row per period, written", "before it is due"], "Then"),
        panel(356, "2. Find the root", ["late periods grouped to", "the first late pipeline"], "Then"),
        panel(692, "3. Rank", ["page tier: best tier among", "it and all that read it"]),
      ]}
      wires={[
        { id: "first", points: [[308, 125], [356, 125]] },
        { id: "second", points: [[644, 125], [692, 125]] },
      ]}
    />
  ),
};
