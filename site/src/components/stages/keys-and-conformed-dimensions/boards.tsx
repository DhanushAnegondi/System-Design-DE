import type { ReactNode } from "react";
import { Board, HeaderBox, MiniTable, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { accountId, APP, BILLING, lookup, md, versions } from "./scenes";

const width = 288;
const [left, middle, right] = [20, 356, 692];
const [first, second] = versions;

function panel(x: number, label: string, children: ReactNode, nextLabel?: string): BoardProps["panels"][number] {
  return {
    id: label, label, x, y: 64, width, height: 254, nextLabel,
    content: <HeaderBox width={width} height={254} title={[label]}>{children}</HeaderBox>,
  };
}

const Lines = ({ lines, y }: { lines: readonly string[]; y: number }) => lines.map((line, i) => <text key={line} x={12} y={y + i * 20}>{line}</text>);

const wires = [
  { id: "read", points: [[308, 174], [356, 174]] },
  { id: "write", points: [[644, 174], [692, 174]] },
] as const;

const chain = (
  <Board
    title="One account, two systems" height={376}
    description={`The identity load reads app ${APP}, billing ${BILLING} and the approved match table. It writes one account ID, two key map entries and two version rows.`}
    panels={[
      panel(left, "Two source keys", <Lines y={84} lines={[`app ${APP}`, `billing ${BILLING}`, "approved match table", "says: same account"]} />, "Read"),
      panel(middle, "Identity load", <Lines y={84} lines={["Looks up each key.", "New account: assigns an ID.", "Approved partner: reuses it.", "Changed attribute: adds", "a version."]} />, "Write"),
      panel(right, "Key map and versions", <>
        <Lines y={80} lines={[`account ID ${accountId}`]} />
        <MiniTable x={12} y={92} widths={[132, 132]} headers={["Key map", "Account ID"]}
          rows={[`app ${APP}`, `billing ${BILLING}`].map((k) => ({ cells: [k, accountId] }))} />
        <MiniTable x={12} y={176} widths={[88, 88, 88]} headers={["Row key", "From", "Country"]}
          rows={versions.map((v) => ({ cells: [v.key, md(v.from), v.country] }))} />
      </>),
    ]}
    wires={wires}
  />
);

const lookups = (
  <Board
    title="A fact finds its key" height={376}
    description="The fact load maps the source key to the account ID, then picks the version whose time range holds the event."
    panels={[
      panel(left, "Invoice arrives", <Lines y={84} lines={[`billing ${BILLING}`, `dated ${second.from}`, "00:00 UTC"]} />, "Read"),
      panel(middle, "Fact load", <Lines y={84} lines={["1. Source key to account ID.", "2. Version where", "valid_from <= event_at", "and event_at < valid_to.", "Zero or two versions: no fact."]} />, "Write"),
      panel(right, "Fact row stores", <>
        <Lines y={84} lines={[`row key ${lookup.boundary.account_key}`]} />
        <MiniTable x={12} y={108} widths={[176, 88]} headers={["Invoice dated", "Row key"]}
          rows={[
            { cells: [`on ${second.from}`, lookup.boundary.account_key], highlight: true },
            { cells: [`before ${second.from}`, lookup.late_old.account_key] },
          ]} />
        <Lines y={208} lines={[`Row ${first.key} ends where`, `row ${second.key} begins.`]} />
      </>),
    ]}
    wires={wires}
  />
);

export const keyBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  { id: "chain", label: "One account", caption: "Each system keeps its own identifier; the warehouse adds the one they share.", content: chain },
  { id: "lookup", label: "Facts find a key", caption: "A fact points at the version that was true when it happened, not at today's.", content: lookups },
];
