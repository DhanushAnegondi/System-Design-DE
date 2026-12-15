// The lesson's tables and code cards (content/claims/p29.md). Card text is the capture's own copy of each step of
// the SQL the PostgreSQL run executed, so nothing is retyped (W16; tests/component/data-profiling-observers).
import { CodeCard, Rows } from "@/components/page/data-blocks";
import capture from "@/generated/patterns/p29.json";
import { BATCHES, money, profile, verdict } from "./scenes";

const SQL: Record<string, { sql: string }> = capture.ran;

/** What each card needs and what it gives. */
const CAPTIONS: Record<string, string> = {
  schema: "PostgreSQL 16: batches, staged rows, published rides, profiles, overrides and a calendar of expected days",
  stage_function: "Needs the tables above: stores one batch and its rows under the day's lock",
  publish_function: "Needs the tables above: returns published, held, stale or duplicate",
  call_publish: "Publishes the staged batch d8-cents: held at first, stale once a higher version of the day exists",
  override: "A person accepts the fare rule for one batch, here d8-cents; running it twice adds nothing",
  offline_profiles: "One statement: rows and middle fare of each published day",
  engine_statistics: "The database's own figure for the share of rides with no zone; use your schema name",
  alert_waiting: "Newest version of a day still staged or held 2 hours after staging; the check time is a fixed example",
  alert_not_published: "Days past their deadline with nothing published, and what did arrive",
  alert_row_count: "Published batches whose ride count differs from their profile",
};

export function Card({ step }: { step: string }) {
  if (!SQL[step]) throw new Error(`<Card step="${step}">: no card of that name`);
  return (
    <CodeCard lang="sql" caption={CAPTIONS[step]}>
      {SQL[step].sql}
    </CodeCard>
  );
}

export function Day8() {
  const cents = profile("d8-cents");
  const zones = profile("d8-zones");
  const odd: Record<string, string> = {
    "d8-cents": `fare ${money(cents.middle)}`,
    "d8-zones": `${zones.zones} without zone`,
    "d8-short": `${profile("d8-short").rows} rows`,
    "d8-empty": `${profile("d8-empty").rows} rows`,
    "d8-good": "nothing",
  };
  return (
    <Rows
      stack={false}
      caption="Day 8, delivered five times"
      rows={BATCHES.map((batch) => ({ Batch: batch, "What is odd": odd[batch], Result: verdict(batch) }))}
    />
  );
}

export function HardRules() {
  const row = (rule: string, when: string) => ({ Rule: rule, "Fails when": when });
  return (
    <Rows
      stack={false}
      caption="Rules nobody can override"
      rows={[
        row("ids", "a ride id is repeated or missing"),
        row("other_day", "a ride day is missing or differs from the batch's day"),
        row("fare_missing", "a ride has no fare, a fare below 0, or NaN"),
      ]}
    />
  );
}

export function SoftRules() {
  const row = (rule: string, when: string, history: string) => ({ Rule: rule, "Fails when": when, "Needs 3 days": history });
  return (
    <Rows
      stack={false}
      caption="Rules a person can override"
      rows={[
        row("no_rows", "the batch has no rows", "no"),
        row("zones", "over 5% of rows have no zone", "no"),
        row("rows", "row count under 0.7 or over 1.5 times usual", "yes"),
        row("fare", "middle fare under 0.5 or over 2 times usual", "yes"),
      ]}
    />
  );
}

export function WhichOne() {
  const row = (when: string, choose: string) => ({ "Your situation": when, "Choose, and its price": choose });
  return (
    <Rows
      caption="Which one fits"
      rows={[
        row("wrong is worse than late", "an online gate; publishing waits"),
        row("late is worse than wrong", "an offline profile; bad data shows"),
        row("a table new to you", "engine statistics; rough figures"),
        row("a known legal range", "a fixed limit; needs an owner"),
        row("the normal level moves", "a baseline limit; creep gets in"),
      ]}
    />
  );
}

const march = (day: string) => `${Number(day.slice(8))} March`;

export function AlertAnswers() {
  const { waiting, not_published, row_count_one_deleted } = capture.alerts;
  const [day, batch, status] = waiting[0];
  const [id, then, now] = row_count_one_deleted[0];
  const row = (watch: string, answer: string) => ({ Watch: watch, "Example answer": answer });
  return (
    <Rows
      caption="What the three queries found"
      rows={[
        row("Waiting too long", `${march(day)}, ${batch}, ${status}`),
        row("Expected, not published", not_published.map(([d, s]) => `${march(d)} ${s}`).join("; ")),
        row("Rows changed since publish", `${id}: ${then} published, ${now} now`),
      ]}
    />
  );
}

const [RIDES, SCAN, DAYS] = [400_000, 2_000_000, 365];
const n = (value: number) => value.toLocaleString("en-US");

export function ScaleCost() {
  const year = RIDES * DAYS;
  return (
    <>
      <p>
        Estimated, assuming {n(RIDES)} rides a day and a plain scan of {n(SCAN)} rows a second. Profiling one day takes about {n(RIDES / SCAN)} seconds, spent while the day&apos;s lock is held. Profiling a year offline reads {n(year)} rows, about {n(year / SCAN)} seconds.
      </p>
      <p>
        With ten times the rides, those become {n((10 * RIDES) / SCAN)} seconds and {n((10 * year) / SCAN)} seconds. Counting distinct ids, sorting for the median, copying the day into the ride table and waiting for locks are extra.
      </p>
    </>
  );
}
