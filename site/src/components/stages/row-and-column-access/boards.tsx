// The two ideas, each as three small panels read left to right.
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

export const accessBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "checks", label: "Two checks", caption: "A privilege says what may be touched; a policy says which rows are left.",
    content: board("Two checks", "The connected role first needs a privilege on the table and columns, and then a row policy decides which rows it gets.", [
      panel(left, "Role", ["who is", "connected"], "May it?"),
      panel(middle, "Privilege", ["GRANT: which table", "and which columns"], "Which?"),
      panel(right, "Policy", ["which rows are", "visible to it"]),
    ]),
  },
  {
    id: "request", label: "One request", caption: "One login serves every zone, so the zone is set again for each transaction.",
    content: board("One request", "The API begins a transaction, sets the request zone for that transaction only, reads, and commits, so the next request starts clean.", [
      panel(left, "Begin", ["a transaction on", "one connection"], "Set"),
      panel(middle, "Request zone", ["set for this", "transaction only"], "Read"),
      panel(right, "Read, commit", ["the policy filters;", "the value ends"]),
    ]),
  },
];
