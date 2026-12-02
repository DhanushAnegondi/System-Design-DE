import type { ReactNode } from "react";
import { Board, HeaderBox, MiniTable, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { capture, cells, q } from "./data";

const width = 288;
const [left, middle, right] = [20, 356, 692];

function panel(x: number, label: string, children: ReactNode, nextLabel?: string): BoardProps["panels"][number] {
  return {
    id: label, label, x, y: 64, width, height: 214, nextLabel,
    content: <HeaderBox width={width} height={214} title={[label]}>{children}</HeaderBox>,
  };
}

const Lines = ({ lines, y }: { lines: readonly string[]; y: number }) => lines.map((line, i) => <text key={line} x={12} y={y + i * 20}>{line}</text>);

const renamed = cells(q.update_anomaly.after.rows);
const [station, name] = cells(q.insert_gap.check.rows)[0];
const [member, before] = cells(q.delete_loss.before.rows)[0];
const [, after, kept] = cells(q.delete_loss.after.rows)[0];

const failures = (
  <Board
    title="Three failures" height={336}
    description="On one wide sheet a rename can reach only some rows, a station with no ride has nowhere to go, and deleting a ride can delete a member."
    panels={[
      panel(left, "Change", <>
        <MiniTable x={12} y={68} widths={[72, 76, 116]} headers={["ride", "station", "name"]}
          rows={renamed.map((r, i) => ({ cells: [String(r[0]), String(r[1]), String(r[2])], highlight: i === 0 }))} />
        <Lines y={172} lines={["One ride was updated."]} />
      </>),
      panel(middle, "Add", <Lines y={86} lines={[
        `New station ${station}`,
        String(name),
        "Insert on the sheet:",
        `SQLSTATE ${q.insert_gap.sheet.sqlstate}`,
        `no ${q.insert_gap.sheet.column}, no row`,
      ]} />),
      panel(right, "Delete", <>
        <Lines y={86} lines={[`Delete the only ride of ${member}`]} />
        <MiniTable x={12} y={108} widths={[144, 60, 60]} headers={["rows for them", "before", "after"]}
          rows={[{ cells: ["on the sheet", String(before), String(after)], highlight: true }, { cells: ["in members", String(kept), String(kept)] }]} />
      </>),
    ]}
  />
);

const copies = (
  <Board
    title="Two copies, two writers" height={336}
    description="The app writes six split tables. A load job reads stations and zones and writes the flat dim_station that analysts query."
    panels={[
      panel(left, "App writes", <Lines y={86} lines={["plans", "members", "zones", "stations", "bikes", "rides"]} />, "Read"),
      panel(middle, "Load job", <Lines y={86} lines={["Reads stations, zones.", "Insert, or update by", "station_id.", "Marks deleted ones", "in_source false."]} />, "Write"),
      panel(right, "dim_station", <>
        <MiniTable x={12} y={68} widths={[64, 120, 80]} headers={["station", "name", "zone_name"]}
          rows={cells(capture.load_walk.first_run.rows).slice(0, 4).map((r) => ({ cells: [String(r[0]), String(r[1]), String(r[3])] }))} />
        <Lines y={202} lines={[`First 4 of ${capture.row_counts.stations} rows.`]} />
      </>),
    ]}
    wires={[
      { id: "read", points: [[308, 152], [356, 152]] },
      { id: "write", points: [[644, 152], [692, 152]] },
    ]}
  />
);

export const boards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  { id: "failures", label: "One wide sheet", caption: "All three come from storing facts about stations and members on ride rows.", content: failures },
  { id: "copies", label: "Write and read copies", caption: "Keep the station ID in both places, and join on it.", content: copies },
];
