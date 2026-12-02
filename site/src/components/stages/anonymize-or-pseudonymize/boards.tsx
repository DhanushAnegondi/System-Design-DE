// The two promises, each as three small panels read left to right.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";

const width = 288;
const [left, middle, right] = [20, 356, 692];

function panel(x: number, label: string, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  const content = (
    <HeaderBox width={width} height={168} title={[label]}>
      {lines.map((line, i) => <text key={line} x={12} y={80 + i * 22}>{line}</text>)}
    </HeaderBox>
  );
  return { id: label, label, x, y: 64, width, height: 168, nextLabel, content };
}

const thread = [
  { id: "first", points: [[308, 148], [356, 148]] },
  { id: "second", points: [[644, 148], [692, 148]] },
] as const;

const board = (title: string, description: string, panels: BoardProps["panels"]) => (
  <Board title={title} height={280} description={description} panels={panels} wires={thread} />
);

export const releaseBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "keep", label: "Keep a way back", caption: "One rider's rows stay together, so someone must guard the way back.",
    content: board("Keep a way back", "The email is replaced by a token. A mapping table or a secret key, held apart, can lead from the token back to the person.", [
      panel(left, "Email", ["names the rider", "directly"], "Swap"),
      panel(middle, "Token", ["stands in for it,", "and joins still work"], "Guard"),
      panel(right, "Way back", ["a mapping table or a key,", "held apart"]),
    ]),
  },
  {
    id: "remove", label: "Remove detail", caption: "A released count has no row per person; the size of the group is what protects.",
    content: board("Remove detail", "Rider rows are grouped into wider bands and counted, and only groups of five riders or more are released.", [
      panel(left, "Rider rows", ["email, zone,", "birth year"], "Group"),
      panel(middle, "Counts", ["no email, no token,", "wider age bands"], "Check"),
      panel(right, "Release", ["only groups of", "5 riders or more"]),
    ]),
  },
];
