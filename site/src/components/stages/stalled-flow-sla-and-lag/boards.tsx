import type { ReactNode } from "react";
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { check, hhmm, minutes } from "./scenes";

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

const burst = check("F");
const counted = (
  <Board
    title="Few records can be the later problem" height={280}
    description={`At ${hhmm(burst.at)} one partition has more records waiting and the other has waited far longer.`}
    panels={burst.partitions.map((p) =>
      panel(p.partition ? right : left, `Partition p${p.partition}`, [
        `${p.lag} record${p.lag === 1 ? "" : "s"} waiting`,
        `first unread from ${hhmm(p.oldest_unread_at!)}`,
        `waited ${minutes(p.oldest_unread_age_s!)}`,
        p.behind ? "behind" : "not behind",
      ]))}
    // Two partitions side by side, not a sequence: no thread between them.
    wires={[]}
  />
);

const [before, written, restarted] = [check("B"), check("C"), check("C_restart")];
const lag = (c: typeof before) => c.partitions.map((p) => p.lag).join(" and ");
const uncommitted = (
  <Board
    title="In the table, still counted as lag" height={280}
    description="The consumer saved rows, closed without committing its offsets, and read the same records again after a restart."
    panels={[
      panel(left, "Rows saved", [`table ${before.rows} to ${written.rows} rows`, "database committed"], "Close"),
      panel(middle, "Offsets not committed", [`lag still ${lag(written)}`, `group ${written.group_state}`], "Restart"),
      panel(right, "Read again", [`${restarted.rows} rows, no duplicate`, "same place in the log", `lag ${lag(restarted)}`]),
    ]}
    wires={[
      { id: "first", points: [[308, 148], [356, 148]] },
      { id: "second", points: [[644, 148], [692, 148]] },
    ]}
  />
);

const stopped = check("E");
const quiet = (
  <Board
    title="Nothing waiting, nothing new" height={280}
    description={`At ${hhmm(stopped.at)} the source has stopped and the consumer has caught up: lag is zero and the table is old.`}
    panels={[
      panel(left, "Consumer group", [`${stopped.group_state}, ${stopped.members} member`, `lag ${lag(stopped)}`, "looks healthy"]),
      panel(middle, "Whole table", [`${stopped.rows} rows`, `newest ${minutes(stopped.table_age_s)} old`]),
      panel(right, "Per station", stopped.stations.map((s) => `${s.station_id}: ${s.age_s === null ? "no event in table" : `${minutes(s.age_s)} old`}`)),
    ]}
    // Three readings taken at one moment, not a sequence.
    wires={[]}
  />
);

export const stallBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  { id: "count", label: "Count or waiting time", caption: "Lag is log end minus committed offset, here a count of records. The first unread record's age says how long they waited.", content: counted },
  { id: "uncommitted", label: "Written, not committed", caption: "Lag follows the committed offset, not what reached the table.", content: uncommitted },
  { id: "quiet", label: "Zero lag, old table", caption: "A stopped source adds nothing new. Once the consumer catches up lag is zero, so check the table too.", content: quiet },
];
