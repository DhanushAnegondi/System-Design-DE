import type { ReactNode } from "react";
import { Board, CodeBox, HeaderBox, MiniTable, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { balance, capture, commit, keyed, rollback } from "./data";

const width = 288;
const [left, middle, right] = [20, 356, 692];
const customer = keyed[0].sent.customer_id;
const rows = (n: number) => `${n} ${n === 1 ? "row" : "rows"}`;

function panel(x: number, label: string, children: ReactNode, nextLabel?: string): BoardProps["panels"][number] {
  return {
    id: label, label, x, y: 64, width, height: 214, nextLabel,
    content: <HeaderBox width={width} height={214} title={[label]}>{children}</HeaderBox>,
  };
}

const Lines = ({ lines, y }: { lines: readonly string[]; y: number }) => lines.map((line, i) => <text key={line} x={12} y={y + i * 20}>{line}</text>);

const wires = [
  { id: "send", points: [[308, 152], [356, 152]] },
  { id: "result", points: [[644, 152], [692, 152]] },
] as const;

const without = (
  <Board
    title="Retry with no key" height={336}
    description="The job sends the second award twice. A table with no key stores both and the customer's balance is too high."
    panels={[
      panel(left, "Job sends", <>
        <MiniTable x={12} y={68} widths={[48, 136, 80]} headers={["Send", "Order", "Points"]}
          rows={keyed.map((d, i) => ({ cells: [i + 1, d.sent.order_id, d.sent.points], highlight: i === 2 }))} />
        <Lines y={204} lines={["Send 3 repeats send 2."]} />
      </>, "Insert"),
      panel(middle, "Table with no key", <MiniTable x={12} y={68} widths={[48, 136, 80]} headers={["Row", "Order", "Points"]}
        rows={capture.no_key.rows.map((r) => ({ cells: [r.entry_id, r.order_id, r.points], highlight: r.entry_id === 3 }))} />, "Sum"),
      panel(right, "One balance", <Lines y={86} lines={[
        `Customer ${customer}`,
        `Stored: ${balance(capture.no_key.rows, customer)} points`,
        `Earned: ${balance(capture.keyed.rows, customer)} points`,
        "No statement failed.",
      ]} />),
    ]}
    wires={wires}
  />
);

const withKey = (
  <Board
    title="Retry with a key" height={336}
    description="The same four sends against a table whose key is unique. The repeated send returns no row."
    panels={[
      panel(left, "Insert, or skip", <>
        <CodeBox x={12} y={68} width={264} lines={["ON CONFLICT (idempotency_key)", "DO NOTHING", "RETURNING ..."]} />
        <Lines y={152} lines={["order-points:<order_id>", "Same event, same key."]} />
      </>, "Run"),
      panel(middle, "Rows returned", <MiniTable x={12} y={68} widths={[48, 136, 80]} headers={["Send", "Order", "Returned"]}
        rows={keyed.map((d, i) => ({ cells: [i + 1, d.sent.order_id, d.returned.length], highlight: !d.returned.length }))} />, "Result"),
      panel(right, "Ledger", <>
        <MiniTable x={12} y={68} widths={[184, 80]} headers={["Order", "Points"]}
          rows={capture.keyed.rows.map((r) => ({ cells: [r.idempotency_key.split(":")[1], r.points] }))} />
        <Lines y={196} lines={[`${customer}: ${balance(capture.keyed.rows, customer)} points`]} />
      </>),
    ]}
    wires={wires}
  />
);

const twins = (
  <Board
    title="Two senders, one key" height={336}
    description="The second sender blocks until the first transaction ends. A commit leaves it with no row; a rollback lets it insert."
    panels={[
      panel(left, "Sender A", <CodeBox x={12} y={68} width={264} payload lines={["BEGIN", `insert ${commit.sent.order_id}`, `returns ${rows(commit.first_returned.length)}`, "not committed yet"]} />, "Same key"),
      panel(middle, "Sender B waits", <>
        <CodeBox x={12} y={68} width={264} payload lines={[`insert ${commit.sent.order_id}`]} />
        <Lines y={128} lines={[`wait_event_type: ${commit.waiting[0].wait_event_type}`, `wait_event: ${commit.waiting[0].wait_event}`]} />
      </>, "A ends"),
      panel(right, "Sender B returns", <>
        <MiniTable x={12} y={68} widths={[132, 132]} headers={["A ends with", "B inserts"]}
          rows={[commit, rollback].map((r) => ({ cells: [r.first_ends_with, rows(r.second_returned.length)] }))} />
        <Lines y={180} lines={["Both runs, same key:", rollback.sent.key]} />
      </>),
    ]}
    wires={wires}
  />
);

export const keyBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  { id: "without", label: "No key", caption: "A lost reply and one retry are enough to pay twice.", content: without },
  { id: "with", label: "With a key", caption: "The database, not the job, remembers what was done.", content: withKey },
  { id: "twins", label: "At the same time", caption: "No look-before-insert step is needed: the index makes the late sender wait.", content: twins },
];
