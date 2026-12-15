// The lesson's tables and code cards (content/claims/p28.md). Card text is cut from the capture's own copy of the
// SQL file the PostgreSQL run executed, so nothing is retyped (W16; tests/component/constraint-enforcement).
import { CodeCard, Rows } from "@/components/page/data-blocks";
import capture from "@/generated/patterns/p28.json";

const [, ...split] = capture.sql["cards.sql"].replace(/\r\n/g, "\n").split(/^-- step: (\w+)\n/m);
const SQL: Record<string, string> = {};
for (let i = 0; i < split.length; i += 2) SQL[split[i]] = split[i + 1].trimEnd();

/** What each card needs and what it gives. */
const CAPTIONS: Record<string, string> = {
  schema: "PostgreSQL 16: the rides table with its rules, the staged batch as text, and the rejects",
  load_function: "Needs the four tables above: returns inserted, repeats and rejected",
  call_load: "With six riders, ride x001 stored and batch b1 staged: returns 2, 1, 7 the first time",
  call_load_limit: "Allow 20% rejects: with b1 this raises, 7 of 10, and nothing lands",
  rejects: "Which rows of b1 were set aside, and why",
  add_rule_not_valid: "A new fare cap of 100, checked from now on and not on old rows",
  validate: "After the old rows are fixed: check them, under the weaker lock",
  not_null_in_steps: "Add a zone column that must be filled: five transactions, with a stop after the first",
  duplicates: "Ride ids stored more than once: no rows when all is well",
  checks: "Staged and rejected rows per batch, the oldest reject, and NaN fares",
};

export function Card({ step }: { step: string }) {
  if (!SQL[step]) throw new Error(`<Card step="${step}">: no card of that name`);
  return (
    <CodeCard lang="sql" caption={CAPTIONS[step]}>
      {SQL[step]}
    </CodeCard>
  );
}

export function RuleKinds() {
  const row = (rule: string, refuses: string) => ({ Rule: rule, "What it refuses": refuses });
  return (
    <Rows
      caption="Five kinds of rule"
      rows={[
        row("not null", "an empty value"),
        row("check", "a row that fails a condition about itself, such as fare >= 0"),
        row("unique or primary key", "a value that is already there"),
        row("foreign key", "a value the other table does not have, such as an unknown rider"),
        row("exclusion", "two rows that overlap, such as two bookings of one bike"),
      ]}
    />
  );
}

export function SlipsPast() {
  const { passes } = capture;
  const got = (code: string | null) => (code === null ? "stored" : `refused ${code}`);
  const row = (tried: string, happened: string, close: string) => ({ "Looks forbidden": tried, "What happens": happened, "Close the gap": close });
  return (
    <Rows
      caption="What gets past, and how to close the gap"
      rows={[
        row("an empty fare under fare >= 0", got(passes.null_under_check), "also say NOT NULL"),
        row("two empty promo codes under unique", passes.two_null_unique === null ? "both stored" : "refused", "NULLS NOT DISTINCT"),
        row("an empty foreign key", got(passes.null_foreign_key), "also say NOT NULL"),
        row("a NaN fare under fare >= 0", got(passes.nan_one_sided), "add an upper limit too"),
        row("3.999 into numeric(8,2)", `stored as ${passes.stored_3_999}`, "check the text before casting"),
      ]}
    />
  );
}

export function LoadRuns() {
  const { first, replay, rider_added } = capture.load;
  const row = (load: string, counts: number[]) => ({ Load: load, "Stored, repeats, rejected": counts.join(", ") });
  return (
    <Rows
      stack={false}
      caption="The same batch, loaded three times"
      rows={[row("first", first.counts), row("replay", replay.counts), row("rider added", rider_added.counts)]}
    />
  );
}

export function WhichOne() {
  const row = (when: string, choose: string, price: string) => ({ "Your situation": when, Choose: choose, Price: price });
  return (
    <Rows
      caption="Which one fits"
      rows={[
        row("a bad row must never exist", "a constraint, and the write fails", "one bad row can stop a whole batch"),
        row("rows stand alone and the others should not wait", "a constraint plus quarantine", "readers see part of the batch, and someone must work the rejects"),
        row("the rule is new or soft", "keep the row, flag it and count it", "readers see bad rows"),
        row("the rule is about many rows or the whole batch", "check the batch with the live rows under one shared lock, then publish", "a publish step, and writers take turns"),
        row("the store does not enforce it", "check in the load and again after publishing", "another writer or a race can get past"),
      ]}
    />
  );
}

export function LockModes() {
  const { locks } = capture.rollout;
  const mode = (name: string) => name.replace(/Lock$/, "").replace(/(?<=[a-z])(?=[A-Z])/g, " ").toUpperCase();
  const row = (change: string, lock: string) => ({ Change: change, "Lock on rides": mode(lock) });
  return (
    <Rows
      stack={false}
      caption="The lock each change takes on rides"
      rows={[
        row("add a check", locks.plain_add_check),
        row("add a check NOT VALID", locks.not_valid_check),
        row("VALIDATE CONSTRAINT", locks.validate),
        row("add a foreign key", locks.add_foreign_key),
        row("SET NOT NULL", locks.set_not_null),
      ]}
    />
  );
}

const [PER_DAY, DAYS_KEPT, SCAN] = [200_000, 730, 2_000_000];
const n = (value: number) => value.toLocaleString("en-US");

export function ScaleCost() {
  const kept = PER_DAY * DAYS_KEPT;
  return (
    <>
      <p>
        Estimated, assuming {n(PER_DAY)} new rides a day, 2 years kept and a scan of {n(SCAN)} rows a second. Loading one day through our function means {n(PER_DAY)} error-catching blocks.
      </p>
      <p>
        Checking a new rule over {n(kept)} stored rides takes about {n(kept / SCAN)} seconds. At ten times the table it is about {n((10 * kept) / SCAN)} seconds.
      </p>
    </>
  );
}
