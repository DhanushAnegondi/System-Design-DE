// The one idea as a small drawing: split where a failure or a bill needs it, choose with a condition, restore with a drill.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { AccountsBoard } from "./accounts";

const width = 288;

function panel(x: number, label: string, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  const content = (
    <HeaderBox width={width} height={122} title={[label]}>
      {lines.map((line, i) => <text key={line} x={12} y={82 + i * 20}>{line}</text>)}
    </HeaderBox>
  );
  return { id: label, label, x, y: 64, width, height: 122, nextLabel, content };
}

export const accounts: BoardDeckProps["boards"][number] = {
  id: "accounts",
  label: "Accounts",
  caption: "Choose an environment and a recovery plan to see which boxes stay in view and what a lost region needs.",
  content: <AccountsBoard />,
};

export const oneIdea: BoardDeckProps["boards"][number] = {
  id: "idea",
  label: "One idea",
  caption: "Split accounts where a failure or a bill needs it, pick each service for a condition, and restore each layer once.",
  content: (
    <Board
      title="Split, choose, restore"
      height={224}
      description="First the accounts and databases are split where a failure or a bill needs the split. Then each service is chosen with the condition that picks it. Last, every layer gets a recovery target and a drill that restores it and queries the result."
      panels={[
        panel(20, "1. Split", ["accounts, databases, roles;", "a split where a bill needs it"], "Then"),
        panel(356, "2. Choose", ["each service has a condition", "that makes it the right one"], "Then"),
        panel(692, "3. Restore", ["a target for each layer;", "a drill that restores it"]),
      ]}
      wires={[
        { id: "first", points: [[308, 125], [356, 125]] },
        { id: "second", points: [[644, 125], [692, 125]] },
      ]}
    />
  ),
};
