// The captured results the lesson names (scripts/capture_patterns.py p02), and the practice answers.
import { Code, Rows } from "@/components/page/data-blocks";
import { capture, short } from "./scenes";

const { s1, s2, s3, s4, s5, s6, s7, s8 } = capture;
const list = (values: string[]) => values.join(", ");

/** The captured riders query, with its driver placeholder written as :key. */
export const ReadSql = () => (
  <Code>{capture.sql["source.sql"].split("-- step: riders_masked\n")[1].split("-- step:")[0].replace(/%\(key\)s/g, ":key").trim()}</Code>
);

export function Rules() {
  const source = s1.asis.rows.find((r) => r[0] === "u02") as string[];
  const copy = s1.masked.riders.rows.find((r) => r[0] === "u02") as (string | number)[];
  const row = (column: string, rule: string, was: string, now: string) => ({ column, rule, "u02 in source": was, "u02 in copy": now });
  return (
    <Rows
      caption="The rules, shown on rider u02"
      rows={[
        row("name", "dropped", source[1], "not copied"),
        row("email", "keyed token", source[2], short(String(copy[1]))),
        row("phone", "last two digits", source[3], String(copy[2])),
        row("birth date", "year only", source[4], String(copy[3])),
      ]}
    />
  );
}

export const NewColumn = () => (
  <Rows
    caption="After adding national_id to the source"
    rows={[
      { job: "as-is, no column list", result: `fails with error ${s7.asis.sqlstate}` },
      { job: "masked, columns named", result: `runs, same ${s7.masked_columns.length === s1.masked.riders.columns.length ? "five" : s7.masked_columns.length} columns` },
    ]}
  />
);

export const Snapshot = () => (
  <p>
    This run copied {list(s5.this_run)}. Ticket {s5.added} was committed between the two reads; the next run copied {s5.added} as well.
  </p>
);

export const Crash = () => (
  <Rows
    caption="Rider u01's zone in the copy"
    rows={[
      { moment: "before the run", zone: s6.before.u01 },
      { moment: "inside the open transaction", zone: s6.inside.u01 },
      { moment: "after the session closed", zone: s6.after_crash.u01 },
      { moment: "after the next run", zone: s6.rerun.u01 },
    ]}
  />
);

export function Joins() {
  const rider = (matches: string[][], ticket: string) => matches.find((m) => m[0] === ticket)?.[1] ?? "no rider";
  return (
    <Rows
      caption="Which rider each ticket joins to"
      rows={s1.masked.tickets.rows.map((r) => {
        const ticket = String(r[0]);
        return { ticket, "with lower-casing": rider(s2.matches, ticket), "without it": rider(s2.without_lower_trim, ticket) };
      })}
    />
  );
}

export const Guessing = () => (
  <p>
    In our run, {s3.candidates} candidate numbers matched {s3.found_unkeyed} of the {s3.stored_phones} stored phones when hashed without a key. The same guesses matched {s3.found_in_keyed} of the keyed values.
  </p>
);

export const NewKey = () => (
  <p>
    With only the riders reloaded under a second key, {s4.riders_new_key.length} tickets found a rider. Once the tickets were reloaded with it too, {s4.tickets_too.length} tickets found a rider again.
  </p>
);

export const Where = () => (
  <Rows
    caption="Mask on copy against mask at read"
    rows={[
      { question: "the copy stores", "mask on copy": "masked values", "mask at read": "real values" },
      { question: "the real value, from the copy", "mask on copy": "cannot be read back", "mask at read": "readable by a role allowed on the table" },
      { question: "what you must guard", "mask on copy": "the key and the source", "mask at read": "the table under the view too" },
    ]}
  />
);

export function Estimate() {
  const { read_bytes: read, token_bytes: tokens } = capture.estimate;
  return (
    <ul>
      <li>Estimated, assuming 1,000,000 riders of 200 bytes each and one full copy a night: about {read / 1e6} MB read a night.</li>
      <li>The email tokens alone take {tokens / 1e6} MB, with HMAC-SHA-256 written as 64 hex characters a rider (1 MB is 1,000,000 bytes).</li>
    </ul>
  );
}

// Practice: the inputs the question states (content/claims/p02.md). The answers below are worked from them.
const RIDERS: string[][] = [
  ["u01", "asha@example.com", "555-0101", "1990-03-14"],
  ["u02", "Ben@Example.com", "555-0102", "1985-07-02"],
  ["u03", "chen@example.com", "", "1998-11-23"],
];
const TICKETS = [["t1", "ben@example.com"], ["t2", "asha@example.com"], ["t3", "asha@example.com"], ["t4", "nobody@example.com"]] as const;

export const PracticeRows = () => (
  <>
    <Rows caption="Source riders" rows={RIDERS.map(([rider, email, phone, born]) => ({ rider, email, phone: phone || "no phone", born }))} />
    <Rows caption="Support tickets" rows={TICKETS.map(([ticket, email]) => ({ ticket, email }))} />
  </>
);

export function PracticeAnswer({ only }: { only: "values" | "joins" }) {
  if (only === "values") {
    const [u01, , u03] = RIDERS;
    return (
      <p>
        u01: phone {u01[2].slice(-2)}, birth year {u01[3].slice(0, 4)}. u03: phone {u03[2] ? u03[2].slice(-2) : "empty"}, because there was none to cut.
      </p>
    );
  }
  const join = (same: (a: string, b: string) => boolean) => TICKETS.filter(([, email]) => RIDERS.some((r) => same(email, r[1]))).map(([ticket]) => ticket);
  const normal = join((a, b) => a.trim().toLowerCase() === b.trim().toLowerCase());
  const raw = join((a, b) => a === b);
  return (
    <p>
      {normal.length} tickets join ({list(normal)}). Without lower-casing, {raw.length} join ({list(raw)}), because u02 signed up with capital letters.
    </p>
  );
}
