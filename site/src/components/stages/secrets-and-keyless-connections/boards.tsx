// The two ordered procedures of the page, each as three small panels read left to right.
import type { ReactNode } from "react";
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";

const width = 288;
const [left, middle, right] = [20, 356, 692];

function panel(x: number, label: string, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  const content: ReactNode = (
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

export const secretBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "rotate", label: "Rotate a password", caption: "A rotation has a half-done state: with one user, the database changes before the secret does.",
    content: board("Rotate a password", "The rotation creates a pending password, sets it in the database, tests it and then moves the current label to it.", [
      panel(left, "Create pending", ["a new password,", "not yet in use"], "Set"),
      panel(middle, "Set in database", ["the database changes", "before the label"], "Test"),
      panel(right, "Test, then label", ["current moves only", "after the test"]),
    ]),
  },
  {
    id: "cut", label: "Cut off a login", caption: "Rotating is not cutting off: sessions that are already open stay open until you end them.",
    content: board("Cut off a login", "Move applications to a verified second login, stop the leaked login signing in, then end its sessions.", [
      panel(left, "Move the apps", ["to a second login", "you have tested"], "Block"),
      panel(middle, "Stop sign-in", ["change the password", "or disable the login"], "End"),
      panel(right, "End its sessions", ["and confirm that", "none is left"]),
    ]),
  },
];
