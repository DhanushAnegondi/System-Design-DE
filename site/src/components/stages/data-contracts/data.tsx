// The decision tables, the estimate, the failures and the follow-ups. Wording is content/claims/d3.md.
import { Reveal } from "@/components/page/reveal";
import { BYTES_PER_RIDE, CONSUMERS, extraCopy, fortnights, PER_FORTNIGHT, RIDES_PER_DAY, WINDOW_DAYS } from "./rules";

const n = (value: number) => value.toLocaleString("en-US");

function Rows({ label, head, rows, keepSecond }: { label: string; head: readonly string[]; rows: readonly (readonly string[])[]; keepSecond?: boolean }) {
  return (
    // On a phone the first column would otherwise split a word across lines; a one-word second column too.
    <table aria-label={label} className={`mt-4 w-full text-left [&_tr>*:first-child]:[overflow-wrap:normal] [&_tr>*:first-child]:[word-break:normal] ${keepSecond ? "[&_tr>*:nth-child(2)]:whitespace-nowrap" : ""}`}>
      <thead>
        <tr>
          {head.map((title) => (
            <th key={title} className="pr-3 text-left">{title}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((cells) => (
          <tr key={cells[0]}>
            {cells.map((cell, i) => (
              <td key={head[i]} className="py-1 pr-3 align-top">{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export const Verdicts = () => (
  <Rows
    label="The five changes, decided"
    keepSecond
    head={["Change", "Decision", "What to do"]}
    rows={[
      ["Add promo_code, optional, default empty", "Accept", "Send it when ready. Old readers ignore it, and new readers fill the default."],
      ["Drop station_id", "Refuse", "Deprecate it first. Remove it only after no consumer reads it."],
      ["fare_cents from int to long", "Migrate", "Readers first, then the producer."],
      ["New status refunded", "Migrate", "Each consumer decides what refunded means for its own numbers, then the producer sends it."],
      ["fare_cents now holds dollars", "Refuse", "Add a new field and keep the old one until the window ends."],
    ]}
  />
);

export const Choices = () => (
  <Rows
    label="Four ways to take a change"
    head={["Choice", "Use it when", "What it costs"]}
    rows={[
      ["Change in place", "The change is additive: old readers ignore it and new readers have a default.", "A reader that copies every column into a fixed target can still break."],
      ["A new version beside the old", "The change is breaking and consumers need time to move.", "Two copies to store and run until the last consumer has moved."],
      ["Reject unknown columns", "The contract is the gate: a column nobody agreed does not get in.", "The producer waits for the contract to change first."],
      ["Evolve the table", "The new column was agreed and the table must take it.", "Allow it on that one write. Session-wide, a stray column gets in."],
    ]}
  />
);

export function Sizes() {
  const window = extraCopy(RIDES_PER_DAY, BYTES_PER_RIDE, WINDOW_DAYS);
  const tenfoldRides = RIDES_PER_DAY * 10;
  const tenfold = extraCopy(tenfoldRides, BYTES_PER_RIDE, WINDOW_DAYS);
  const rounds = fortnights(CONSUMERS, PER_FORTNIGHT);
  return (
    <>
      <p>
        <strong>Estimate.</strong> Assume {n(RIDES_PER_DAY)} rides a day at {BYTES_PER_RIDE} bytes each, two versions kept for a {WINDOW_DAYS} day window, and a second version that holds only the window&apos;s data.
      </p>
      <Rows
        label="What two versions cost"
        head={["Cost", "Arithmetic", "Result"]}
        rows={[
          ["The extra copy", `${n(RIDES_PER_DAY)} x ${BYTES_PER_RIDE} x ${WINDOW_DAYS} = ${n(window)} bytes`, `${window / 1e9} GB, before compression`],
          ["The migration", `${CONSUMERS} consumers, ${PER_FORTNIGHT} moving each fortnight: ${CONSUMERS} / ${PER_FORTNIGHT} = ${rounds} fortnights`, `${rounds * 2} weeks, plus slack`],
        ]}
      />
      <ul>
        <li>A new version rebuilt over all of history costs the whole table, not the window.</li>
        <li>At {n(tenfoldRides)} rides a day the same window holds {tenfold / 1e9} GB.</li>
      </ul>
      <p>
        Storage grows with traffic, but the window ends only when the slowest consumer has moved. By our judgement the first limit you meet is that wait, not the disk.
      </p>
    </>
  );
}

const BROKEN = [
  [
    "Field dropped, the table fills nulls",
    "The count of empty fares rises and the total falls.",
    "Restore the field upstream. The producer resends the day as a higher revision, which replaces it.",
  ],
  [
    "Unit changed silently",
    "The per-ride average moves 100x.",
    "Hold new batches. The producer corrects and resends those days as higher revisions.",
  ],
  [
    "An old reader meets a new enum value",
    "A read error, or a default hides it.",
    "Add the value to the reader. Replay the held batches; days already published with the default are resent by the producer as higher revisions.",
  ],
  [
    "A new column is ignored by an incremental model",
    "The column is absent in the table.",
    "Add it, then backfill old rows on purpose: no setting fills them.",
  ],
  [
    "Schema evolution left on for the whole session",
    "A stray column appears.",
    "Drop it by plan, then turn evolution on per write.",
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
  [
    "Is adding a column safe?",
    "For which reader, and in which system. An old Avro reader ignores it, but SELECT * into a fixed target can still break.",
    "Always.",
  ],
  [
    "Is that change backward or forward compatible?",
    "Say who reads what: a new reader of old data, or an old reader of new data.",
    "A word with no direction.",
  ],
  [
    "The contract passed but revenue dropped.",
    "A shape check is not meaning: dollars in fare_cents keep the name and the type.",
    "The contract covers it.",
  ],
  [
    "Who upgrades first?",
    "It depends on the change: readers first for a widened type, and each consumer decides what a new symbol means.",
    "The producer, it is their change.",
  ],
  [
    "A producer dropped fare_cents and the load still succeeded. Why?",
    "Delta sets a table column missing from the written data to null with no error, unless a constraint says otherwise. Check the count of empty fares.",
    "Delta validates the schema.",
  ],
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
