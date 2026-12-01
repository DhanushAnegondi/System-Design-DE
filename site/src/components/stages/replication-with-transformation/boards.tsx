import type { ReactNode } from "react";
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { capture, short } from "./scenes";

const width = 288;
const [left, middle, right] = [20, 356, 692];
const { s1, s8 } = capture;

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

const u02 = s1.masked.riders.rows[1] as (string | number)[];
const whole = `${s1.asis.row_count} riders, ${s1.asis.columns.length} columns`;

const asis = (
  <Board
    title="Copy as-is" height={280}
    description="The job selects every column from the source and inserts the rows into the copy unchanged."
    panels={[
      panel(left, "Source riders", [whole, "name, email, phone"], "Select all"),
      panel(middle, "Copy job", ["no column list", "nothing changed"], "Insert"),
      panel(right, "Rider copy", [whole, "same personal values"]),
    ]}
    wires={thread}
  />
);

const copy = (
  <Board
    title="Mask on the way" height={280}
    description="The query on the source drops the name, turns the email into a keyed token, cuts the phone and the birth date, and only that result reaches the copy."
    panels={[
      panel(left, "Source riders", ["u02, Ben@Example.com", "555-0102, 1985-07-02"], "Masking query"),
      panel(middle, "Copy job", ["sends the key", "names each column"], "Insert"),
      panel(right, "Rider copy", [`token ${short(String(u02[1]))}`, `phone ${u02[2]}, born ${u02[3]}`]),
    ]}
    wires={thread}
  />
);

const read = (
  <Board
    title="Mask at read" height={280}
    description="The copy holds the real values. The analyst role may read a view that hides them and is refused the table under it."
    panels={[
      panel(left, "Rider copy", [whole, "real values stored"], "View reads"),
      panel(middle, "Masked view", ["email domain only", "two phone digits"], "Role reads"),
      panel(right, "Analyst role", [`view: ${s8.view.row_count} rows`, "table: permission denied"]),
    ]}
    wires={thread}
  />
);

export const copyBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  { id: "asis", label: "As-is", caption: "The simplest job, and the widest spread of personal data.", content: asis },
  { id: "copy", label: "Mask on copy", caption: "The copy never receives the real values.", content: copy },
  { id: "read", label: "Mask at read", caption: "The values are stored, and hidden when someone reads.", content: read },
];
