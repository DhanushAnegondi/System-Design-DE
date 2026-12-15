// The captured statements and results the lesson names (scripts/capture_patterns.py p11).
import { Code, Rows } from "@/components/page/data-blocks";
import { stripSqlComments } from "@/lib/sql";
import { capture, listed, north, rates } from "./scenes";

const { s1, s2, s4, s5, s6, s7, s8, s9, s10, s11, estimate } = capture;
const step = (name: string) => stripSqlComments(capture.sql["steps.sql"].split(`-- step: ${name}\n`)[1].split("-- step:")[0]).trim();

export const SwapSql = () => (
  <Code>{`BEGIN;\n${step("publish").replace(/%\((\w+)\)s/g, ":$1")}\n-- If the UPDATE changed 0 rows: ROLLBACK and stop.\n-- If it changed 1 row, the caller puts the same :new in the table name:\n${step("replace_view").replace("{version}", "{new}")}\nCOMMIT;`}</Code>
);

export const Late = () => (
  <>
    <Rows
      caption="Publishes that arrive late"
      rows={[
        { publish: "the same publish again, after a roll back", "rows changed": String(s5.retry.rows_changed), live: String(s5.retry.release.live_version), highest: String(s5.retry.release.highest_version) },
        { publish: "second of two publishers, expected 1, new 5", "rows changed": String(s6.second_rows_changed), live: String(s6.release.live_version), highest: String(s6.release.highest_version) },
      ]}
    />
    <p>The second publisher waited on the first one&apos;s transaction (wait event {s6.waiting[1]}). The first published version 4.</p>
  </>
);

export const Waiting = () => (
  <>
    <Rows
      caption="One reader still in its transaction"
      rows={[
        { step: "swap with a 1 s lock_timeout", result: `gave up, ${s8.with_timeout.sqlstate}`, then: `live stays ${s8.with_timeout.release.live_version}` },
        { step: "swap with no timeout", result: `waits for ${s8.waiting_lock[0]}`, then: s8.waiting_lock[1] ? "granted" : "not granted yet" },
        { step: "new reader with a 1 s lock_timeout", result: `gave up, ${s8.new_reader.sqlstate}`, then: "no rows" },
        { step: "after the first reader commits", result: "the swap finishes", then: `live becomes ${s8.after_reader_commits.live_version}` },
      ]}
    />
    <p>So we give the swap a short lock_timeout and try again: an assumed 2 s, 3 tries, then tell a person.</p>
  </>
);

export const Columns = () => (
  <Rows
    caption="Replacing a view with other columns"
    rows={[
      { change: "rename cents_per_minute to price", result: `refused, ${s9.renamed.sqlstate}` },
      { change: "add a column at the end", result: `accepted: ${s9.appended.join(", ")}` },
    ]}
  />
);

const read = (rows: unknown) => `${rates(rows).length} rows`;
const refused = (code: string | null) => (code ? `refused, ${code}` : "allowed");

export const Permissions = () => (
  <Rows
    caption="What the reader role gets"
    rows={[
      { asks: "current_rates", "before a swap": read(s10.before.view), "after it": read(s10.after.view) },
      { asks: "the live version table", "before a swap": refused(s10.before.live_table), "after it": refused(s10.after.live_table) },
      { asks: "rates_v1", "before a swap": refused(s10.before.rates_v1), "after it": refused(s10.after.rates_v1) },
    ]}
  />
);

export const Retention = () => (
  <Rows
    caption="Dropping versions"
    rows={[
      { try: "drop the live version", result: refused(s11.live) },
      { try: "drop an old version", result: s11.old ? refused(s11.old) : "dropped" },
      { try: "roll back to the dropped one", result: `fails, ${s11.roll_back_to_dropped}` },
    ]}
  />
);

export function Missing() {
  const lost = rates(s7.view_before).filter(([zone]) => !rates(s7.view_after).some(([z]) => z === zone));
  return (
    <p>
      In our run, {listed(lost)} was added to the live table after the next version had been built. After the swap the view returned no such row.
    </p>
  );
}

const GB = 1_000_000_000;
export const Estimate = () => (
  <p>
    Estimated, assuming 10,000,000 rows of 100 bytes and 3 versions kept: about {estimate.version_bytes / GB} GB a version, {estimate.kept_bytes / GB} GB kept, before indexes.
  </p>
);

export function PracticeAnswer({ only }: { only: 1 | 2 | 3 | 4 | 5 }) {
  if (only === 1) return <p>{north(s1.view)} cents. The view still reads rates_v1.</p>;
  if (only === 2) return <p>{north(s2.view)} cents. rates_v1 still holds {listed(s2.rates_v1_after)}.</p>;
  if (only === 3) {
    const { missing_zones, bad_prices } = s4.problems;
    return <p>It is not published: {missing_zones.join(", ")} is missing and {bad_prices.join(", ")} is not above zero. Live stays {s4.release.live_version}.</p>;
  }
  if (only === 4) {
    const { highest_version, live_version } = s5.retry.release;
    return <p>Version {live_version}. The retry changed {s5.retry.rows_changed} rows: it needs a new number above {highest_version}, and 2 is not above {highest_version}.</p>;
  }
  return <p>Refused with {s9.renamed.sqlstate}: the column names must stay the same.</p>;
}
