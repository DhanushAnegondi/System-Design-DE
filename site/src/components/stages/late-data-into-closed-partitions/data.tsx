// The captured tables the lesson names (scripts/capture_patterns.py p06).
import { Rows } from "@/components/page/data-blocks";
import { capture, DAYS, short, shown } from "./scenes";

const { batches, crash, b4, snapshot_after_b2: old, resend, estimate, rules } = capture;
const fmt = (n: number) => n.toLocaleString("en-US");
const perDay = (daily: unknown) => Object.fromEntries(DAYS.map((day) => [short(day), shown(daily, day)]));
const listed = (daily: unknown) => (daily as [string, number, number][]).map(([day]) => `${short(day)} showed ${shown(daily, day)}`).join(" and ");

export function Batches() {
  const rows = Object.entries(batches).map(([batch, readings], i) => ({
    batch,
    "run on": short(rules.reopen.batches[i].run_day),
    "readings: id, sensor, event day, temperature": (readings as [string, string, string, number][])
      .map(([reading, sensor, day, temp]) => `${reading} ${sensor} ${short(day)} ${temp.toFixed(1)}`)
      .join("; "),
  }));
  return <Rows caption="Three batches, one run each" rows={rows} />;
}

export const Crash = () => (
  <Rows
    caption="After a crash between the two commits of B3, then a retry"
    rows={[
      { moment: "after the crash", ...perDay(crash.days_from_input.after_crash.daily) },
      { moment: "retry: days from the whole batch", ...perDay(crash.days_from_input.retry.daily) },
      { moment: "retry: days from new rows only", ...perDay(crash.days_from_appended.retry.daily) },
    ]}
  />
);

export const Resends = () => (
  <p>
    Sending B3 again left every total as it was, and sending B1 again after B3 left 07-01 at {shown(resend.b1_after_b3.daily, DAYS[0])}. A batch where r2 came back with another temperature was refused whole: {resend.changed_content.error}.
  </p>
);

export const OnlyThoseDays = () => {
  const kept = DAYS.slice(1).every((day) => {
    const files = (all: Record<string, string[]>) => all[day].join();
    return files(b4.reopen.files_before) === files(b4.reopen.files_after);
  });
  return (
    <p>
      One more reading for 07-01 (batch B4) turned that day into {shown(b4.reopen.daily, DAYS[0])}. {kept ? "The data files of 07-02 and 07-03 stayed the same files." : "Other days' files changed."}
    </p>
  );
};

export const FirstShown = () => <p>In the run, a read of the snapshot saved after B2 still worked after B3: {listed(old.scanned_after_b3)}.</p>;

export const Estimate = () => (
  <p>
    Estimated from assumed inputs (10,000 sensors, one reading a minute): {fmt(estimate.readings_per_day)} readings a day. A batch that touches 30 old days rereads {fmt(estimate.rows_for_30_old_days)} rows. Recomputing 3 full days every hour reads {fmt(estimate.three_full_days_hourly)} rows a day. A 3-day lookback also rereads today&apos;s partial day, an assumed 3.5 days per run, or {fmt(estimate.three_and_a_half_days_hourly)} rows a day. These count rows read, not time or cost.
  </p>
);

export function PracticeAnswer() {
  return (
    <Rows
      caption="Published (readings, highest temperature) after B3"
      rows={([["drop", rules.drop], ["look back 1 day", rules.lookback], ["reopen", rules.reopen]] as const).map(([rule, r]) => ({ rule, ...perDay(r.batches[2].daily) }))}
    />
  );
}

export function PracticeRevisions() {
  const rows = rules.revision.batches[2].revisions as [string, number, number, number][];
  return (
    <Rows
      caption="Revision table after B3"
      rows={rows.map(([day, revision, readings, max]) => ({ day: short(day), revision, readings, max: max.toFixed(1) }))}
    />
  );
}

export function PracticeNext() {
  const added = (b4.revision.revisions as [string, number, number, number][]).filter((r) => r[0] === DAYS[0]).at(-1)!;
  return (
    <p>
      Under reopen, 07-01 becomes {shown(b4.reopen.daily, DAYS[0])}. Under revision, 07-01 gets revision {added[1]}: {added[2]} readings, highest {added[3].toFixed(1)}.
    </p>
  );
}
