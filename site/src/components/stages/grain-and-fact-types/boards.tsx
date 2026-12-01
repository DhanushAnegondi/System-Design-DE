import type { ReactNode } from "react";
import { Board, HeaderBox, MiniTable, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { bikeShare, capture, cells, q, row, sends } from "./data";

const width = 288;
const [left, middle, right] = [20, 356, 692];

function panel(x: number, label: string, children: ReactNode, nextLabel?: string): BoardProps["panels"][number] {
  return {
    id: label, label, x, y: 64, width, height: 214, nextLabel,
    content: <HeaderBox width={width} height={214} title={[label]}>{children}</HeaderBox>,
  };
}

const Lines = ({ lines, y }: { lines: readonly string[]; y: number }) => lines.map((line, i) => <text key={i} x={12} y={y + i * 20}>{line}</text>);

/** A table's grain sentence, broken at commas and then to the panel's width. */
const wrap = (sentence: string) => sentence.split(/(?<=,) /).flatMap((part) => part.match(/.{1,34}(?:\s|$)/g)!.map((line) => line.trim()));

const grain = (table: "fct_ride" | "fct_station_day" | "fct_bike_repair") => wrap(bikeShare.tables[table].grain);
const [ride] = bikeShare.tables.fct_ride.sample_rows;
const [night] = bikeShare.tables.fct_station_day.sample_rows;
const [repair] = bikeShare.tables.fct_bike_repair.sample_rows;

const sentences = (
  <Board
    title="One row, one sentence" height={336}
    description="Three fact tables and the sentence that says what one row of each is."
    panels={[
      panel(left, "Transaction", <>
        <Lines y={80} lines={["fct_ride", ...grain("fct_ride")]} />
        <Lines y={180} lines={[`${ride[0]}: fare ${ride[9]}`]} />
      </>),
      panel(middle, "Periodic snapshot", <>
        <Lines y={80} lines={["fct_station_day", ...grain("fct_station_day")]} />
        <Lines y={180} lines={[`station key ${night[1]}: ${night[2]} bikes`]} />
      </>),
      panel(right, "Accumulating", <>
        <Lines y={80} lines={["fct_bike_repair", ...grain("fct_bike_repair")]} />
        <Lines y={180} lines={[`${repair[0]}: four timestamps`]} />
      </>),
    ]}
  />
);

const [, , rides, fares, , joinedRows, joinedFares] = row(q.mixed_grain_fanout.rows, 21);
const repairs = Number(joinedRows) / Number(rides);

const fanOut = (
  <Board
    title="Join and count twice" height={336}
    description="A bike with two repairs, joined on the bike key alone, repeats every one of its rides."
    panels={[
      panel(left, "Rides of bike 21", <Lines y={86} lines={[`rows: ${rides}`, `fares: ${fares}`]} />, "Join"),
      panel(middle, "Repairs of bike 21", <Lines y={86} lines={[`rows: ${repairs}`, "joined on bike_key"]} />, "Result"),
      panel(right, "After the join", <Lines y={86} lines={[`rows: ${joinedRows}`, `fares: ${joinedFares}`, "No error is raised."]} />),
    ]}
    wires={[
      { id: "join", points: [[308, 152], [356, 152]] },
      { id: "result", points: [[644, 152], [692, 152]] },
    ]}
  />
);

const sent = (at: number) => [String(sends[at].revision), String(sends[at].count), sends[at].answer];
const table = (at: number[]) => (
  <MiniTable x={12} y={68} widths={[88, 80, 96]} headers={["revision", "bikes", "answer"]} rows={at.map((i) => ({ cells: sent(i), highlight: sends[i].answer !== "applied" }))} />
);

const reload = (
  <Board
    title="Reload a night" height={336}
    description="One station and night: newer revisions are applied, a late one is stale and a second count for one revision is a conflict."
    panels={[
      panel(left, "First sends", table([0, 1, 2]), "Later"),
      panel(middle, "Late and rival", table([3, 4]), "Stored"),
      panel(right, "Kept row", <Lines y={86} lines={[`bikes: ${cells(capture.reload.rev2_other.stored)[0][1]}`, `revision: ${cells(capture.reload.rev2_other.stored)[0][2]}`, "One row for that night."]} />),
    ]}
    wires={[
      { id: "later", points: [[308, 152], [356, 152]] },
      { id: "stored", points: [[644, 152], [692, 152]] },
    ]}
  />
);

export const boards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  { id: "sentences", label: "Three kinds", caption: "Whether a row stores a number is a separate choice from these three.", content: sentences },
  { id: "fanout", label: "Join and count twice", caption: "Two grains in one join: count each fact at its own grain first.", content: fanOut },
  { id: "reload", label: "Reload a night", caption: "A late, older revision is turned down. A second count for one revision keeps the first.", content: reload },
];
