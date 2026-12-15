// The tables, the estimates, the failures and the follow-ups. Wording is content/claims/i2.md.
import type { ReactNode } from "react";
import { Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import { SLO, badNeeded, budgetMinutes, copySeconds, periods, workersNeeded } from "./rules";

const n = (value: number) => value.toLocaleString("en-US");

/** A short sum stays on one line at 390 px; a break inside "14.4 x 1% x 60" reads as separate numbers. */
export const Sum = ({ children }: { children: ReactNode }) => <span className="whitespace-nowrap">{children}</span>;

const BUDGET = budgetMinutes(periods(SLO.windowDays), SLO.goalPercent);

export const Objective = () => (
  <Rows
    caption="Our freshness objective"
    rows={[
      { Part: "Indicator", "Our setting": `Table age at most ${SLO.maxAgeMinutes / 60} hours, judged each minute. Age is now minus the newest published row's time.` },
      { Part: "Objective", "Our setting": `${SLO.goalPercent}% of the minutes in ${SLO.windowDays} days are good` },
      { Part: "Error budget", "Our setting": `${BUDGET} bad minutes (${BUDGET / 60} hours) of ${n(periods(SLO.windowDays))}` },
      { Part: "A minute we cannot measure", "Our setting": "Counts as bad" },
    ]}
  />
);

export const Alerts = () => (
  <Rows
    caption="Our two alerts"
    rows={[
      { Alert: "Page", "Fires when": `${SLO.pageWindow / 60}-hour burn rate of ${SLO.pageBurn} or more`, "At least": `${badNeeded(SLO.pageBurn, SLO.pageWindow, SLO.goalPercent)} bad minutes of ${SLO.pageWindow}` },
      { Alert: "Ticket", "Fires when": `${SLO.ticketWindow / 1440}-day burn rate of ${SLO.ticketBurn} or more`, "At least": `${badNeeded(SLO.ticketBurn, SLO.ticketWindow, SLO.goalPercent)} bad minutes of ${n(SLO.ticketWindow)}` },
    ]}
  />
);

export const Objectives = () => (
  <Rows
    caption="Our recovery objectives per data set"
    rows={[
      { "Data set": "Ride app database", "Recovery point objective": "5 minutes", "Recovery time objective": "1 hour" },
      { "Data set": "Revenue table", "Recovery point objective": "none beyond the raw copy", "Recovery time objective": "4 hours" },
    ]}
  />
);

export const FourWays = () => (
  <Rows
    caption="Four ways back"
    rows={[
      { Way: "Rewind the table", "Right when": "One table, a recent bad write, history still kept", "Cost or trap": "It also rewinds the good writes made after the point: replay them" },
      { Way: "Restore to a new instance", "Right when": "A database is damaged", "Cost or trap": "Writes made on the old one after the point are carried over or recorded as lost; repoint the application" },
      { Way: "Rebuild from the raw copy", "Right when": "History has expired, or the logic was wrong for weeks", "Cost or trap": "Slow, see the estimate; re-apply erasures and corrections" },
      { Way: "Fail over to a replica", "Right when": "The site or server is lost", "Cost or trap": "Not for a bad write: a bad delete is copied too" },
    ]}
  />
);

export function Sizes() {
  const days = 400;
  const perDay = 3;
  const rto = 240;
  const notice = 60;
  const total = days * perDay;
  const left = rto - notice;
  const seconds = copySeconds(2_000_000, 200);
  return (
    <>
      <p>
        <strong>Estimated, assuming</strong> 400 days of history, 3 minutes to rebuild a day, days that are independent, a recovery time objective of 240 minutes of which 60 go to noticing and deciding, and 2 TB to copy back at 200 MB a second.
      </p>
      <Rows
        caption="Size estimate: rebuilding and copying back"
        rows={[
          { Step: "Rebuild with one worker", Working: `${days} x ${perDay} minutes`, Result: `${n(total)} minutes, ${total / 60} hours` },
          { Step: "Recovery time still unused after noticing", Working: `${rto} - ${notice} minutes`, Result: `${left} minutes` },
          { Step: "Workers needed", Working: `${n(total)} / ${left}, rounded up`, Result: String(workersNeeded(days, perDay, rto, notice)) },
          { Step: "Copy 2 TB back", Working: `${n(2_000_000)} MB / 200 MB a second`, Result: `${n(seconds)} s, about ${Math.floor(seconds / 3600)} h ${Math.round((seconds % 3600) / 60)} min` },
        ]}
      />
      <p className="mt-4">
        These times come before any check or replay time.
      </p>
    </>
  );
}

const BROKEN = [
  ["History expired before anyone noticed", "The restore query is refused.", "Rebuild from the raw copy beside the table, and set the history longer than your slowest detection."],
  ["A backup that was never restored", "A drill finds it, or the incident does.", "Restore beside the live data, query it, fix the backup, and schedule drills."],
  ["The replica holds the same bad rows", "A compare of the replica with the raw copy shows the same bad rows.", "Use a point-in-time restore, not a failover."],
  ["The monitor has no data and shows green", "No measurement arrives, and the board stays green: only an alert on missing data or the monitor's own heartbeat shows it.", "Count a missing minute as bad, then restore the monitor's feed."],
  ["The restored table loses good later writes", "A per-key compare against the raw copy from the last good load's end position shows keys that are missing.", "Replay good input from that position in the raw copy before the cutover."],
] as const;

export const Failures = () => (
  <>
    {BROKEN.map(([what, notice, repair]) => (
      <Reveal key={what} label={what}>
        <p>You notice: {notice}</p>
        <p>Repair: {repair}</p>
      </Reveal>
    ))}
  </>
);

const ASKED = [
  ["What is your service level objective?", "The indicator, the goal, the window and what happens when the budget is spent. Ours: table age at most 2 hours, 99% of the minutes in 30 days, and risky releases pause when the budget is gone.", "99.9% uptime."],
  ["We have replicas, so we are covered?", "Not against a bad write. Continuous replication may not protect against corrupted or destroyed data unless there is versioning or point-in-time recovery too.", "Yes."],
  ["Recovery point objective zero for the warehouse?", "The table is derived, so its limit is the raw copy, provided the code that built it is kept.", "Back it up more often."],
  ["Why two alerts?", "A fast burn wakes someone within the hour. A slow burn at 1 never reaches 14.4, so the second alert opens a ticket for it.", "In case one fails."],
  ["Where do you restore?", "Beside the live data, check it by querying, then cut over in one transaction.", "Over the broken table."],
] as const;

export const FollowUps = () => (
  <>
    {ASKED.map(([question, strong, weak]) => (
      <Reveal key={question} label={question}>
        <p>Strong: {strong}</p>
        <p>Weak: {weak}</p>
      </Reveal>
    ))}
  </>
);


