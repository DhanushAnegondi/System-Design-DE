// The one idea as a small drawing: hold, find the subtask, repair beside the old job and prove before the switch.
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
  caption: "The lag looks the same for every cause, so hold, read each subtask, then repair beside the old job.",
  content: (
    <Board
      title="Hold, find the subtask, repair beside"
      height={224}
      description="First mark the map provisional and do not restart. Then read each subtask of the count step, not the job as a whole, to tell a hot key from lag, a slow sink and failing checkpoints. Last run a second job beside the old one, compare it with the raw copy and switch the view."
      panels={[
        panel(20, "1. Hold", ["mark the map provisional", "and do not restart"], "Then"),
        panel(356, "2. Find", ["read each subtask,", "not the whole job"], "Then"),
        panel(692, "3. Repair", ["a second job beside the", "old one, compare, switch"]),
      ]}
      wires={[
        { id: "first", points: [[308, 125], [356, 125]] },
        { id: "second", points: [[644, 125], [692, 125]] },
      ]}
    />
  ),
};
