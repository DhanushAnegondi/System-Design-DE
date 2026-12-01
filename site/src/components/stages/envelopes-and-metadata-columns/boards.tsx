import type { ReactNode } from "react";
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { capture, PAYMENTS, RECORDS } from "./scenes";

const width = 288;
const [left, middle, right] = [20, 356, 692];
const [record] = RECORDS;
const [row] = PAYMENTS;
const { first } = capture.s3;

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

const trail = (
  <Board
    title="A payment with no trail" height={280}
    description="The payment service publishes a ride ID and an amount. Finance finds the amount wrong and cannot tell which release wrote it."
    panels={[
      panel(left, "Payment service", [`ride ${record.ride}`, `${record.amount} cents`], "Publish"),
      panel(middle, "Payments topic", ["only the payment", "nothing about it"], "Read"),
      panel(right, "Finance", ["amount wrong?", "who wrote it?"]),
    ]}
    wires={thread}
  />
);

const beside = (
  <Board
    title="Context beside the record" height={280}
    description="Context travels in headers next to the payment, and the loader copies it into columns beside the amount."
    panels={[
      panel(left, "One record", [`value: ${record.ride}, ${record.amount}`, "headers beside it:", `producer: ${record.producer}`], "Read"),
      panel(middle, "Loader", ["copies context", "into columns"], "Write"),
      panel(right, "Payment table", [`cents ${row.amount}`, `producer ${row.producer}`, `offset ${row.offset}`]),
    ]}
    wires={thread}
  />
);

const twice = (
  <Board
    title="Delivered more than once" height={280}
    description="The loader checks the record's place on the topic and its event ID, so a repeat adds no money."
    panels={[
      panel(left, "Payments topic", [`${RECORDS.length} deliveries`, `offsets 0 to ${RECORDS.length - 1}`], "Read"),
      panel(middle, "Loader", ["place seen before?", "event ID seen?"], "Write"),
      panel(right, "Ledger database", [`${first.payment.length} payments`, `${first.outcome.length} outcomes`]),
    ]}
    wires={thread}
  />
);

export const envelopeBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  { id: "trail", label: "No trail", caption: "An amount with no story.", content: trail },
  { id: "beside", label: "Beside it", caption: "The payment keeps its shape.", content: beside },
  { id: "twice", label: "Twice", caption: "One check for each way a record returns.", content: twice },
];
