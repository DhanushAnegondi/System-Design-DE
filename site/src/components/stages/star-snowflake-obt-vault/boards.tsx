import type { ReactNode } from "react";
import { Board, HeaderBox, MiniTable, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { capture, changed, count, joinsOf } from "./scenes";

const width = 288;
const [left, middle, right] = [20, 356, 692];

function panel(x: number, label: string, children: ReactNode): BoardProps["panels"][number] {
  return { id: label, label, x, y: 64, width, height: 214, content: <HeaderBox width={width} height={214} title={[label]}>{children}</HeaderBox> };
}

const Lines = ({ lines, y }: { lines: readonly string[]; y: number }) => lines.map((line, i) => <text key={line} x={12} y={y + i * 20}>{line}</text>);

const { sized, practice } = capture;
const { history } = practice;
// The three layouts are alternatives, so no board draws a thread between them.
const layouts = (
  <Board
    title="One question, three layouts" height={336}
    description="Euros by region and billing period. The star joins two tables, the snowflake shape three, the one big table none."
    panels={[
      panel(left, "Star", <Lines y={86} lines={[...sized.layouts.star, `${joinsOf("star")} joins`]} />),
      panel(middle, "Snowflake shape", <Lines y={86} lines={[...sized.layouts.snowflake, `${joinsOf("snowflake")} joins`]} />),
      panel(right, "One big table", <Lines y={86} lines={[...sized.layouts.obt, `${joinsOf("obt")} joins`]} />),
    ]}
  />
);

const correction = (
  <Board
    title="One correction, three write sizes" height={336}
    description="Germany's region is corrected. The snowflake shape rewrites one row, the star two and the one big table four."
    panels={[
      panel(left, "In dim_country", <Lines y={86} lines={["Snowflake shape", count(changed("snowflake"), "row")]} />),
      panel(middle, "In dim_account", <Lines y={86} lines={["Star", count(changed("star"), "row")]} />),
      panel(right, "In obt_invoice", <Lines y={86} lines={["One big table", count(changed("obt"), "row")]} />),
    ]}
  />
);

const regions = (rows: (string | number)[][]) => (
  <MiniTable x={12} y={68} widths={[132, 132]} headers={["region", "euros"]} rows={rows.map((r) => ({ cells: [String(r[0]), String(r[1])] }))} />
);

const move = (
  <Board
    title="An account moves country" height={336}
    description="Account A1 moves to the US. By the version each invoice was issued under, totals stay in the old region; by the current row they move."
    panels={[
      panel(left, "The change", <Lines y={86} lines={["A1: DE to US", "old row closed", "new row added", "one new invoice"]} />),
      panel(middle, "Value at the time", regions(history.at_time)),
      panel(right, "Value today", regions(history.today)),
    ]}
  />
);

export const boards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  { id: "layouts", label: "Three layouts", caption: "The same invoices and the same totals. Only the joins differ.", content: layouts },
  { id: "correction", label: "One correction", caption: "A value copied onto more rows has more places to change.", content: correction },
  { id: "move", label: "A move", caption: "Choose which of the two a report means before you flatten anything.", content: move },
];
