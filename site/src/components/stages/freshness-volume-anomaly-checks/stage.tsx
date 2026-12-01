"use client";

// One week of loads: the six expected days, each judged in turn, and the run rows of the day in focus. Plain boxes: no connector.
import { useStep } from "@/player/provider";
import { dateOf, dayLabel, FRAMES, n, ROWS, runsOf, stamp, week } from "./scenes";

const box = "rounded-md border border-edge bg-plate p-2 font-mono text-mono-sm";
const label = "m-0! mb-1! text-muted-foreground";
const days = "grid grid-cols-[3.5rem_5.5rem_4rem_1fr] gap-x-2";
const runs = "grid grid-cols-[1.5rem_4.5rem_8.5rem_1fr] gap-x-2";

export function WeekStage() {
  const step = useStep();
  const frame = FRAMES[step ? step.index + 1 : 0];
  const focus = frame.focus < 0 ? null : ROWS[frame.focus];
  const rows = focus ? runsOf(focus.data_day) : [];
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2">
      <dl className={`${box} m-0! grid grid-cols-[8.5rem_1fr] gap-x-2 [&_dd]:m-0! [&_dt]:text-muted-foreground`}>
        <dt>Judged at</dt>
        <dd data-as-of="" className="text-ink">{stamp(week.as_of)} UTC</dd>
      </dl>
      <div className={box}>
        <p className={label}>Each expected day, and what the checker says</p>
        <ul className="m-0! flex list-none flex-col gap-1 p-0!">
          <li className={`m-0! ${days} px-2 text-muted-foreground`} aria-hidden="true">
            <span>Day</span>
            <span>Due</span>
            <span>Arrival</span>
            <span>Volume</span>
          </li>
          {ROWS.map((row, i) => {
            const judged = i < frame.judged;
            const tone = !frame.listed ? "border-edge text-muted-foreground opacity-30" : i === frame.focus ? "border-accent text-ink" : "border-edge text-ink";
            return (
              <li
                key={row.data_day}
                data-row={row.data_day}
                data-due={frame.listed ? row.due : undefined}
                data-arrival={judged ? row.arrival : undefined}
                data-volume={judged ? (row.volume ?? "empty") : undefined}
                data-rides={judged ? String(row.rides ?? "") : undefined}
                className={`m-0! ${days} rounded-sm border px-2 py-0.5 motion-safe:transition-colors motion-safe:duration-500 ${tone}`}
              >
                <span>{frame.listed ? dayLabel(row.data_day) : "-"}</span>
                <span>{frame.listed ? `${dayLabel(row.due.slice(0, 10)).slice(0, 3)} ${row.due.slice(11, 16)}` : "-"}</span>
                <span>{judged ? row.arrival : "-"}</span>
                <span>{judged ? (row.volume ? `${row.volume} ${n(row.rides!)}` : "empty") : "-"}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <div data-runs="" className={`${box} min-h-[7rem]`}>
        <p className={label}>{focus ? `Run table, rows for ${dateOf(focus.data_day)}` : "Run table, rows for the day in focus"}</p>
        {focus ? (
          rows.length ? (
            <ul className="m-0! flex list-none flex-col gap-0.5 p-0!">
              <li className={`m-0! ${runs} text-muted-foreground`} aria-hidden="true">
                <span>#</span>
                <span>status</span>
                <span>finished</span>
                <span>rides</span>
              </li>
              {rows.map((r) => {
                const cells = [String(r.attempt), r.status, stamp(r.finished_at!), r.row_count === null ? "-" : n(r.row_count)];
                return (
                  <li key={r.attempt} data-run={cells.join("|")} className={`m-0! ${runs} text-ink`}>
                    {cells.map((c, k) => <span key={k}>{c}</span>)}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="m-0! text-ink">{`no run row for ${dateOf(focus.data_day)}`}</p>
          )
        ) : (
          <p className="m-0! text-muted-foreground">no day in focus yet</p>
        )}
      </div>
    </div>
  );
}
