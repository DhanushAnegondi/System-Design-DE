// The three ideas of the question as one small flow, in order: clean, link, number.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";

const width = 260;
const height = 120;

function panel(x: number, label: string, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  const content = (
    <HeaderBox width={width} height={height} title={[label]}>
      {lines.map((line, i) => <text key={line} x={12} y={76 + i * 20}>{line}</text>)}
    </HeaderBox>
  );
  return { id: label, label, x, y: 80, width, height, nextLabel, content };
}

const wires = [
  { id: "values", points: [[270, 140], [370, 140]] },
  { id: "groups", points: [[630, 140], [730, 140]] },
] as const;

export const ideaBoards: [BoardDeckProps["boards"][number]] = [
  {
    id: "ideas", label: "Clean, link, number", caption: "Three steps, in this order: make values comparable, join records that share one, then give each group an id that lasts.",
    content: (
      <Board title="Clean, link, number" height={220} wires={wires} description="First clean each email and phone number the same way. Then link records that share one, directly or through another record. Then give each group a customer id that stays the same from run to run." panels={[
        panel(10, "1. Clean", ["lower-case emails;", "verified phones only"], "then"),
        panel(370, "2. Link", ["share an email or", "phone; chains join"], "then"),
        panel(730, "3. Number", ["a customer id that", "lasts between runs"]),
      ]} />
    ),
  },
];
