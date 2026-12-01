// The static boards of the change data capture page. Stream rows are simulated, database rows are one PostgreSQL run.
import type { ReactNode } from "react";
import { Board, HeaderBox, MiniTable, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { done, logged, methods, records } from "./data";
import { SIMULATED } from "@/components/proto/readouts/simulated";


const Lines = ({ lines, y }: { lines: readonly string[]; y: number }) => lines.map((line, i) => <text key={line} x={12} y={y + i * 20}>{line}</text>);

function panel(x: number, width: number, label: string, children: ReactNode, nextLabel?: string): BoardProps["panels"][number] {
  return {
    id: label, label, x, y: 64, width, height: 210, nextLabel,
    content: <HeaderBox width={width} height={210} title={[label]}>{children}</HeaderBox>,
  };
}

const three = (a: [string, ReactNode, string?], b: [string, ReactNode, string?], c: [string, ReactNode]) => [
  panel(20, 288, a[0], a[1], a[2]),
  panel(356, 288, b[0], b[1], b[2]),
  panel(692, 288, c[0], c[1]),
];
const wires = (first: string, second: string): BoardProps["wires"] => [
  { id: "first", points: [[308, 174], [356, 174]], label: { text: first, at: [332, 166] } },
  { id: "second", points: [[644, 174], [692, 174]], label: { text: second, at: [668, 166] } },
];

const stream = (
  <Board
    title="A stream is a bookmark" height={330} footnote={SIMULATED}
    description="The source table keeps its own history of versions. The stream stores only an offset, a bookmark into that history. A task reads the changes since the bookmark."
    panels={three(
      ["raw.orders", <Lines key="a" y={86} lines={["The source table.", "Rows change in place.", "Snowflake keeps earlier", "versions for a while."]} />, "History"],
      ["orders_changes", <Lines key="b" y={86} lines={["The stream.", "Stores one offset and", "holds no rows.", "Works out changes since", "the offset."]} />, "Records"],
      ["apply_orders", <Lines key="c" y={86} lines={["The task's procedure.", "Selects from the stream", "and writes two tables.", "Its commit moves the", "bookmark."]} />],
    )}
    wires={wires("history", "records")}
  />
);

const net = (
  <Board
    title="Seven statements, four records" height={330} footnote={SIMULATED}
    description="Between the two runs, seven statements touched four of the five example orders. The stream returns the net difference: four records. The order that was added and deleted does not appear."
    panels={[
      panel(60, 360, "What the app did", <MiniTable x={12} y={62} widths={[80, 256]} headers={["order", "between 09:00 and 09:20"]} rows={done.map(([id, words]) => ({ cells: [id, words] }))} />, "Net"),
      panel(580, 360, "What a SELECT returns", <>
        <MiniTable x={12} y={62} widths={[56, 96, 96, 88]} headers={["order", "status", "action", "update"]}
          rows={records.map(([id, status, , action, isUpdate]) => ({ cells: [id, status, action, isUpdate ? "TRUE" : "FALSE"] }))} />
        <Lines y={202} lines={["No record for 4823 or 4825."]} />
      </>),
    ]}
    wires={[{ id: "net", points: [[420, 174], [580, 174]], label: { text: "net", at: [500, 166] } }]}
  />
);

const commit = (
  <Board
    title="One transaction" height={330} footnote={SIMULATED}
    description="The procedure reads the records and writes both target tables inside one transaction. A commit moves the bookmark. An error that ends the transaction leaves the tables and the bookmark as they were."
    panels={three(
      ["Read", <Lines key="a" y={86} lines={[`${records.length} records.`, "Keep one per order:", "the INSERT one,", "if there is one."]} />, "Apply"],
      ["One transaction", <Lines key="b" y={86} lines={["Check the ids, then:", "1. MERGE orders_current", "2. set aside bad times", "3. close and add versions", "   in orders_history"]} />, "End"],
      ["Commit or error", <Lines key="c" y={86} lines={["Commit: both tables", "written, bookmark moves.", "Error: nothing written,", "bookmark stays."]} />],
    )}
    wires={wires("apply", "end")}
  />
);

const [updated] = methods.watermark.second_extract;
const other = (
  <Board
    title="Without a stream" height={330}
    description="Two other common setups. A watermark extract asks the table for rows updated after the last one read. Log-based capture reads the database's change log, which also holds deletes."
    panels={[
      panel(60, 360, "Watermark extract", <Lines y={86} lines={["A job asks: rows updated after", "my watermark.", `Second read: ${methods.watermark.second_extract.length} row (${updated[0]} ${updated[1]}).`, `Deleted ${methods.watermark.keys_only_in_target[0]}: not returned.`]} />),
      panel(580, 360, "Log-based capture", <Lines y={86} lines={["A reader takes the database's", "own change log.", `${logged.length} changes read, one of them`, `${logged.at(-1)!.op} ${logged.at(-1)!.id}.`]} />),
    ]}
  />
);

export const boards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  { id: "stream", label: "Stream", caption: "The stream is a place in the table's history, not a second copy of the table.", content: stream },
  { id: "net", label: "Net change", caption: "You get where each order ended up, not every step it took.", content: net },
  { id: "commit", label: "One transaction", caption: "The writes and the bookmark move together.", content: commit },
  { id: "other", label: "Other ways", caption: "Two alternatives, chosen by what the source lets you do.", content: other },
];
