// Two ideas as panels: the six questions with our answers, and the four moves that answer a challenge.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { QUESTIONS } from "./scenes";

type Panel = BoardProps["panels"][number];

function panel(id: string, x: number, y: number, width: number, title: string, body: readonly string[], nextLabel?: string): Panel {
  const height = 68 + body.length * 22;
  return {
    id, label: title, x, y, width, height, nextLabel,
    content: (
      <HeaderBox width={width} height={height} title={[title]}>
        {body.map((line, i) => <text key={line} x={12} y={74 + i * 22}>{line}</text>)}
      </HeaderBox>
    ),
  };
}

const SHORT: Record<string, [title: string, answer: string, draws: string]> = {
  load: ["How old may it be?", "Ours: 5 minutes", "load about every minute"],
  sales: ["Can a sale change?", "Ours: yes", "one row per sale"],
  regions: ["A shop moves region?", "Ours: report may change", "current region only"],
  closing: ["How late can it be?", "Ours: hours", "a closed day can change"],
  size: ["How much at peak?", "Ours: about 46 a second", "no box picked by volume"],
  check: ["What if it is wrong?", "Ours: money is paid", "check against the tills"],
};

// A phone gets one short list in place of six tall panels (writing W14).
const listHeight = 68 + QUESTIONS.length * 64;
const list = (
  <HeaderBox width={320} height={listHeight} title={["Our six answers"]}>
    {QUESTIONS.map((q, i) => {
      const [title, answer, draws] = SHORT[q.box];
      return (
        <g key={q.box}>
          <text x={12} y={74 + i * 64}>{title}</text>
          <text x={28} y={92 + i * 64}>{answer}</text>
          <text x={28} y={110 + i * 64}>{`so: ${draws}`}</text>
        </g>
      );
    })}
  </HeaderBox>
);

const questions = QUESTIONS.map((q, i): Panel => {
  const [title, answer, draws] = SHORT[q.box];
  const wide = panel(q.box, 18 + (i % 3) * 332, 60 + Math.floor(i / 3) * 128, 300, title, [answer, draws]);
  return { ...wide, phone: i === 0 ? { width: 320, height: listHeight, content: list } : null };
});

const MOVES = [
  ["Restate", ["one concrete", "case"], "Walk"],
  ["Walk it", ["through the drawing,", "box by box"], "Judge"],
  ["Verdict", ["holds, breaks,", "or depends"], "Explain"],
  ["Mechanism", ["why it holds, or", "the repair and cost"], undefined],
] as const;
const moves = MOVES.map(([title, body, next], i) => panel(title, 8 + i * 256, 64, 216, title, body, next));
const wires = [0, 1, 2].map((i) => ({ id: `move-${i}`, points: [[224 + i * 256, 120], [264 + i * 256, 120]] as const }));

export const questionBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "six", label: "Six questions", caption: "Each question decides one part of the drawing. The answers are assumed for a coffee chain.",
    content: <Board title="Six questions and the box each one decides" height={320} description="Freshness, whether a sale can change, region history, lateness, volume and the cost of a wrong number, each with the answer assumed for the coffee chain." panels={questions} />,
  },
  {
    id: "moves", label: "Four moves", caption: "Use the same four moves for any “what if”.",
    content: <Board title="Answering a challenge" height={200} wires={wires} description="Restate the challenge as one case, walk it through the drawing, give a verdict, then name the mechanism or the repair and its cost." panels={moves} />,
  },
];
