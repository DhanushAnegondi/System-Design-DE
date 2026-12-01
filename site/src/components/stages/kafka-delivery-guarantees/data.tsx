// The diagnosis table, the two estimates, the failures and the follow-ups. Wording is content/claims/c2.md.
import { Reveal } from "@/components/page/reveal";
import { catchUp, fareIds, redone } from "./rules";

const n = (value: number) => value.toLocaleString("en-US");

const SHOWN = [
  ["Same offset twice, same partition", "One stored record was read twice: the consumer side."],
  ["Different offsets, same partition", "Written to the log twice: the producer side or upstream (a resend, a restart, another sender, a replay job)."],
  ["Different partitions", "Also check the message keys, and whether the partition count changed."],
] as const;

export const WhereFrom = () => (
  <>
    <table aria-label="Where a duplicate came from" className="mt-4 w-full text-left">
      <thead>
        <tr>
          <th className="w-2/5 pr-3 text-left">One fare id shows</th>
          <th className="text-left">Where to look</th>
        </tr>
      </thead>
      <tbody>
        {SHOWN.map(([seen, look]) => (
          <tr key={seen}>
            <td className="py-1 pr-3 align-top">{seen}</td>
            <td className="py-1 align-top">{look}</td>
          </tr>
        ))}
      </tbody>
    </table>
    <p>This assumes the topic was not recreated. Offsets alone do not say which producer-side cause it was.</p>
  </>
);

export function Sizes() {
  const [rate, seconds, average] = [1000, 5, 200];
  const [tenfold, ledger, stopped] = [rate * 10, 12_000, 3600];
  return (
    <>
      <p>
        <strong>Work redone after a crash.</strong> Assuming {n(rate)} fares a second and {seconds} seconds of processed but uncommitted work:{" "}
        <code>{n(rate)} x {seconds} = {n(redone(rate, seconds))}</code> records. At ten times the rate, {n(redone(rate * 10, seconds))}.
      </p>
      <p>
        <strong>Ids to remember.</strong> Assuming an average of {average} fares a second: <code>{average} x 86,400 = {n(fareIds(average))}</code> new ids a day. A separate table of seen ids kept for 7 days holds{" "}
        {n(fareIds(average, 7))}.
      </p>
      <p>
        <strong>Which limit binds at ten times.</strong> Assuming {n(tenfold)} fares a second keep arriving and the writer sustains {n(ledger)} ledger writes a second, {n(ledger - tenfold)} a second are spare. The redone{" "}
        {n(redone(tenfold, seconds))} take {catchUp(redone(tenfold, seconds), ledger, tenfold)} seconds of that. A one hour stop leaves {n(tenfold * stopped)} records:{" "}
        <code>{n(tenfold * stopped)} / {n(ledger - tenfold)} = {n(catchUp(tenfold * stopped, ledger, tenfold))} s</code>, {catchUp(tenfold * stopped, ledger, tenfold) / 3600} hours.
      </p>
      <p>
        So the ledger write rate binds first: catching up takes 5 times as long as the stop, and with nothing spare the lag only grows. Kafka retention binds when the stop, or the age of the oldest unread record, passes 7 days: those records can be gone, and recovery then needs the outbox.
      </p>
    </>
  );
}

const BROKEN = [
  [
    "The reply is lost and the application sends again",
    "One fare id has two offsets in the delivery rows.",
    "Nothing to repair when the ledger is keyed. Cut down the application's own resends.",
  ],
  [
    "The writer crashes after the database commit, before the position commit",
    "One offset appears twice in the delivery rows.",
    "Nothing to repair: the keyed ledger absorbs the second read.",
  ],
  [
    "A writer commits its position first, then crashes",
    "A fare is in the outbox and has no ledger row.",
    "Compare sent fares with the ledger and resend from the outbox, if the row is still kept.",
  ],
  [
    "Fewer copies are in sync than the minimum",
    "The producer gets errors and the outbox grows.",
    "Restore the brokers. The fare service then drains the outbox.",
  ],
  [
    "The writer is stopped longer than the topic keeps records",
    "Lag grows, then an alert says the position had to be reset.",
    "Resend the gap from the outbox, if it still holds it. We keep sent rows 30 days.",
  ],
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
  ["Is Kafka exactly once?", "Name the step and the output: the idempotent producer covers its own retries, transactions cover output inside Kafka, and our key covers the database.", "Yes, if you set idempotence."],
  ["Is acks=all enough?", "Also set the minimum number of in-sync replicas.", "All means all three copies."],
  ["Why not store offsets in the database and drop the key?", "A second copy from the producer has a new offset, so the offset check lets it through.", "Offsets make it exactly once."],
  ["How do you delete old delivery rows?", "After the longest window in which a record can be redelivered or resent. The charge key stays.", "Empty the table every night."],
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
