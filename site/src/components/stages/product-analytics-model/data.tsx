// The tables and SQL of the page. The wording is content/claims/g19.md; every metric and printed statement is the
// DuckDB run's (data/product-analytics-model/capture.json), and the sizes are arithmetic from assumed inputs.
import { CodeCard, Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import capture from "@/generated/modeling/product-analytics.json";
import { count, localDay, MISSED, rate, REPEATS } from "./scenes";

const { plays, month, retention, funnel, late, bridge, day, keys, daily, approx } = capture;
const { by_changes: byChanges, by_events: byEvents } = capture.billing_only;


const premium = (model: string) => capture.by_plan.find((r) => r.model === model && r.plan === "premium")!;
const free = (model: string) => capture.by_plan.find((r) => r.model === model && r.plan === "free")!;

// Assumed for sizing; the events per play are the example's own ratio.
const DAILY_LISTENERS = 20_000_000;
const PLAYS_PER_LISTENER = 25;
const PEAK = 3;
const ARTISTS = 2_000_000;
const WINDOW_DAYS = 28;
export const EVENTS_PER_PLAY = Math.round((capture.counts.events / plays.plays) * 10) / 10;
const PLAYS_A_DAY = DAILY_LISTENERS * PLAYS_PER_LISTENER;
const EVENTS_A_DAY = Math.round(PLAYS_A_DAY * EVENTS_PER_PLAY);

export const Metrics = () => (
  <>
  <Rows
    caption="Counts: their definitions and November's values"
    rows={[
      { metric: "Streams", definition: "plays heard for at least 30 seconds", November: count(plays.streams) },
      { metric: "DAU", definition: "listeners with a stream, not just an app open, on their local day; the mean of 30 days", November: String(month.dau_mean) },
      { metric: "MAU", definition: "different listeners with a stream in the month", November: count(month.mau) },
      { metric: "Streams per active day", definition: "streams over listener-days with a stream", November: String(month.streams_per_active_day) },
    ]}
  />
  <Rows
    caption="Rates and paths: their definitions and November's values"
    rows={[
      { metric: "Skip rate", definition: "plays skipped before 30 seconds over all plays, those with no end included, by the plan at play time", November: rate(plays.skip_rate) },
      { metric: "D7 retention", definition: "share of a signup day's listeners with a stream 7 days later, signups 1 to 23 November", November: rate(retention.right.rate) },
      { metric: "Discovery funnel", definition: "listeners who searched in November; of them, those with a play the app tagged as from search; of those, one streamed; of those, one added to a playlist. Per listener over the month, on the app's tag, with no time window between steps", November: [funnel.searched, funnel.played, funnel.streamed, funnel.added].map(count).join(", ") },
    ]}
  />
  </>
);

export const Clarify = () => (
  <Rows
    caption="Questions to ask, and what each answer changes"
    rows={[
      { ask: "Whose day is a day?", "it changes": "the listener's local day, so each event carries its time zone name" },
      { ask: "Is pressing play a stream?", "it changes": "no, 30 seconds heard, so the play fact needs the time heard" },
      { ask: "Is a new listener one who signed up, or one first seen this month?", "it changes": "signed up, so the cohort comes from the account's signup time" },
      { ask: "Can a plan change arrive late?", "it changes": "yes, from a partner's file, so plan versions start at the effective time" },
      { ask: "How is a stream of a shared track credited?", "it changes": "full credit for listener counts, weights for royalties" },
    ]}
  />
);

export const Size = () => (
  <Rows
    stack={false}
    caption={`Estimated, assuming ${count(DAILY_LISTENERS)} daily listeners and ${PLAYS_PER_LISTENER} plays each`}
    rows={[
      { quantity: "Play fact rows a day", value: count(PLAYS_A_DAY) },
      { quantity: `Events a day, ${EVENTS_PER_PLAY} a play`, value: count(EVENTS_A_DAY) },
      { quantity: `Events a second at ${PEAK} times the mean`, value: count(Math.round((EVENTS_A_DAY / 86_400) * PEAK)) },
      { quantity: "Listener-day rows a day", value: count(DAILY_LISTENERS) },
      { quantity: "Local days one daily batch can touch, plays up to 7 days late", value: "up to 9" },
    ]}
  />
);

export const Method = () => (
  <>
  <Rows
    caption="Steps 1 to 4 on the music app"
    rows={[
      { step: "Consumers", "written down": "the product team's daily dashboard and the royalty team's monthly report" },
      { step: "Questions", "written down": "DAU, MAU, streams, skip rate by plan, D7 retention, the discovery funnel" },
      { step: "Processes", "written down": "a play, a plan change, a search, a playlist add" },
      { step: "Grain", "written down": "one row per play; one row per listener per local day" },
    ]}
  />
  <Rows
    caption="Steps 5 to 8 on the music app"
    rows={[
      { step: "Keys", "written down": "a surrogate key per listener and track version, from a key map; device and local date as columns; a bridge for credits" },
      { step: "History", "written down": "plan and label keep versions; a corrected genre is overwritten" },
      { step: "Physical", "written down": "both facts partitioned by local date, so a late batch replaces whole days" },
      { step: "Validate", "written down": "one wrong-answer test per trap below" },
    ]}
  />
  </>
);

const local = (iso: string) => iso.replace("T", " ").slice(0, 16);
const received = (iso: string) => `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;

export const OnePlay = () => (
  <Rows
    caption={`The events of play ${capture.example_play.fact.play_id}, local time in Los Angeles, received time in UTC`}
    rows={capture.example_play.events.map((e) => ({
      event_id: e.event_id,
      event: e.event_type,
      local: local(e.local_at),
      "ms heard": e.ms_played === null ? "-" : count(e.ms_played),
      received: received(e.received_at),
    }))}
  />
);

export const Tables = () => (
  <Rows
    caption="The model's tables"
    rows={[
      { table: "fact_play", "one row is": "one play: local_date, ms_played, end_reason, is_stream, is_skip, start_inferred, device_id. Keys: user_key, track_key" },
      { table: "fact_user_day", "one row is": "one listener on one local day: plays, streams, skips, ms_played, plan" },
      { table: "dim_user", "one row is": "one plan version of a listener, with valid_from and valid_to. Key: user_key" },
      { table: "dim_track", "one row is": "one version of a track: label, album, genre, validity. Key: track_key" },
      { table: "key_user, key_track", "one row is": "one version's key, given once and never renumbered" },
      { table: "credit", "one row is": "one artist's credit on a track: role and weight. The bridge" },
    ]}
  />
);

const SOLD_TO = "lb21";
const beforeSale = capture.track_history.filter((r) => r.label_id !== SOLD_TO).reduce((sum, r) => sum + r.streams, 0);
const afterSale = capture.track_history.find((r) => r.label_id === SOLD_TO)!.streams;

export const History = () => (
  <Rows
    caption="How each column keeps history"
    rows={[
      { column: "plan", rule: "new version from the effective time", why: "skip rate and royalties by the plan at play time" },
      { column: "home zone", rule: "none yet: nobody moves in the example", why: "a move would need versions to count listeners by where they lived then" },
      { column: "label", rule: "new version", why: `6 tracks sold to another label on 16 November: ${count(beforeSale)} November streams stay with the first label, ${count(afterSale)} go to the buyer` },
      { column: "album", rule: "on the track version, one release per track", why: "a recording on several releases would need a release_id on the event and the play; the example does not capture one" },
      { column: "genre", rule: "overwrite", why: "a fix of a wrong value, true for every play" },
    ]}
  />
);

/** A statement as the run executed it, without its comment lines (the page prints no SQL comments). */
const statement = (sql: string) => sql.replace(/^--.*\n/gm, "");

export const BuildSql = () => (
  <>
    <CodeCard lang="sql" caption="1. The loads not yet built, by load_id">{statement(capture.sql.batch)}</CodeCard>
    <CodeCard lang="sql" caption="2. Each source row once, by its updated_at; one listener version per start time, keys from a key map">{statement(capture.sql.dim_user)}</CodeCard>
    <CodeCard lang="sql" caption="3. The local days this batch changes, late listener and track rows included, none older than the raw events">{statement(capture.sql.touched)}</CodeCard>
    <CodeCard lang="sql" caption="4. The events of those days, one row per event">{statement(capture.sql.events_clean)}</CodeCard>
    <CodeCard lang="sql" caption="5. One row per play, its start inferred when the start event was lost">{statement(capture.sql.play)}</CodeCard>
    <CodeCard lang="sql" caption="6. Those days of the play fact, on the version valid at each start">{statement(capture.sql.fact_play)}</CodeCard>
    <CodeCard lang="sql" caption="7. Sessions of the listeners with plays on those days">{statement(capture.sql.sessions)}</CodeCard>
    <CodeCard lang="sql" caption="8. Those days of the listener-day snapshot, then the loads recorded as built">{`${statement(capture.sql.user_day)}\n\n${statement(capture.sql.done)}`}</CodeCard>
  </>
);

export const RetentionSql = () => <CodeCard lang="sql" caption="D7 retention for signups of 1 to 23 November">{statement(capture.sql.retention)}</CodeCard>;

export const Traps = () => (
  <Rows
    caption="Four traps in November: the wrong and the right answer"
    rows={[
      { trap: "Streams through the artist bridge", wrong: count(bridge.summed_over_artists), right: count(bridge.streams), "test that catches it": "the sum of weights equals the fact's streams" },
      { trap: "Active listeners on 19 November by UTC date", wrong: String(day.utc), right: String(day.local), "test that catches it": "DAU read only from the local-day snapshot" },
      { trap: "Every play counted as a stream", wrong: count(plays.plays), right: count(plays.streams), "test that catches it": "the stream total equals the play_ids whose events show 30,000 ms heard, recounted from the events" },
      { trap: "Premium streams with plan versions by arrival", wrong: count(premium("arrival").streams), right: count(premium("effective").streams), "test that catches it": "no play between a change's effect and arrival sits on the old version" },
    ]}
  />
);

const ZONE_NAMES: Record<string, string> = { "America/Los_Angeles": "Los Angeles", "Asia/Kolkata": "Kolkata", "Europe/London": "London" };

export const Zones = () => (
  <Rows
    caption="Active listeners on 19 November, by zone"
    rows={[
      ...day.zones.map((z) => ({ zone: ZONE_NAMES[z.tz], "local day": String(z.local_day), "UTC day": String(z.utc_day) })),
      { zone: "All", "local day": String(day.local), "UTC day": String(day.utc) },
    ]}
  />
);

export const ByPlan = () => (
  <Rows
    caption="November by plan, three ways to key the plan"
    rows={[
      ["current plan only", "current"],
      ["versions by arrival time", "arrival"],
      ["versions by effective time", "effective"],
    ].map(([name, model]) => ({
      "plan from": name,
      "premium streams": count(premium(model).streams),
      "premium skip rate": rate(premium(model).skip_rate),
      "free skip rate": rate(free(model).skip_rate),
    }))}
  />
);

export const Late = () => (
  <Rows
    caption="November's late and repeated events"
    rows={[
      { measure: "Event rows sent twice", value: count(REPEATS), note: "removed by event_id" },
      { measure: "Streams in each day's first build", value: count(late.in_first_build), note: `${rate(late.first_build_share)} of ${count(late.streams)}` },
      { measure: "After rebuilding two more days", value: count(late.with_two_day_rebuild), note: `${count(MISSED)} still missing` },
      { measure: "After rebuilding the days touched", value: count(late.streams), note: "none missing" },
      { measure: "Active listeners on 19 November, first build", value: String(late.day_users_first_build), note: `${late.day_users} in the end` },
      { measure: "Local days one daily build marked", value: `${daily.days_marked_max} at most`, note: "up to 9 when plays are 7 days late" },
      { measure: `${localDay(`${capture.billing_only.date}T12:00:00Z`, "UTC")}: billing's file in, events held up`, value: `${byChanges.days_marked} days marked, ${byChanges.off_version} plays off`, note: `marking by events alone: ${byEvents.days_marked} days, ${byEvents.off_version} plays on the old plan` },
      { measure: "Listener keys changed, 10 to 11 November builds", value: `${keys.kept.changed} of ${keys.kept.keys}, key map`, note: `renumbered each build: ${keys.renumbered.other_listener} name another listener, and ${count(keys.rows_other_listener)} of ${count(keys.rows)} play rows join one` },
      { measure: "November streams in the royalty report", value: `${count(capture.month_close.on_1_december)} on 1 December`, note: `${count(capture.month_close.on_8_december)} on 8 December` },
    ]}
  />
);

const { input, model, by_repeats: byRepeats, by_stamp: byStamp, by_events: byLate, by_high_water: byHigh } = capture.hostile;
const { model: kept, unannounced } = capture.past_retention;
const loaded = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "long" });

export const Hostile = () => (
  <Rows
    caption="Rows that arrive wrong in October and November: the model, and the model with one rule taken out"
    rows={[
      { case: "resent upgrade", "what arrives": `${input.resent_listener}'s upgrade sent twice, its time corrected, then the old file sent again; every plan change resent a day later`, model: `premium from ${loaded(input.corrected_effective)}; ${model.u0032.snapshot_plays} plays in the snapshot, ${model.u0032.fact_plays} in the play fact`, "rule taken out": `versions not deduplicated: ${byRepeats.u0032.snapshot_plays} against ${byRepeats.u0032.fact_plays}` },
      { case: "late loads", "what arrives": `Every event and plan change loaded ${input.delay_minutes} minutes after its stamp`, model: `${model.missing} plays lost`, "rule taken out": `batch by stamp, not load_id: ${byStamp.missing} plays lost for good, flagged by the completeness check in the build that loses them` },
      { case: "load order, rerun", "what arrives": `A load committed after one with a higher id on ${loaded(input.out_of_order)}; the ${loaded(input.crash)} build dies and is rerun`, model: `${model.missing} plays lost`, "rule taken out": `highest id built as the mark, recorded first: ${byHigh.missing} plays lost for good, flagged by the completeness check` },
      { case: "late account", "what arrives": `${input.late_account}'s account loaded on ${loaded(input.account_loaded)}`, model: `${model.unknown_listener} plays left on key -1`, "rule taken out": `days marked by events only: ${byLate.unknown_listener}` },
      { case: "late label sale", "what arrives": `The 16 November label sale loaded on ${loaded(input.sale_loaded)}`, model: `${count(model.buyer_streams)} streams to the buyer, ${model.streams_old_label} on the old label`, "rule taken out": `days marked by events only: ${count(byLate.buyer_streams)}, and ${byLate.streams_old_label} on the old label` },
      { case: "files sent twice", "what arrives": "The account and credit files each sent twice", model: `D7 cohort ${model.retention.cohort}, ${count(model.weighted_streams)} weighted November streams`, "rule taken out": `every row kept: ${byRepeats.retention.cohort} and ${count(byRepeats.weighted_streams)}` },
      { case: "all of them", "what arrives": `All the cases above, ${model.builds} daily builds against one full build`, model: `${model.rows_differ + model.user_days_differ} rows differ`, "rule taken out": `days marked by events only: ${count(byLate.rows_differ)} plays and ${byLate.user_days_differ} listener-days differ` },
      { case: "expired events", "what arrives": `Raw events before ${loaded(kept.purged_before)} deleted, then a late October track version and plan change`, model: `${count(kept.after.october)} October plays stay`, "rule taken out": `events deleted without telling the build: ${count(unannounced.after.october)} left` },
    ]}
  />
);

export const People = () => (
  <Rows
    caption="Counting people in November: the wrong and the right answer"
    rows={[
      { question: "MAU", wrong: `${count(month.summed_dau)}, the daily counts added`, right: `${count(month.mau)}, distinct` },
      { question: "Active listeners, 16 to 22 November", wrong: `${count(capture.week.summed_daily)}, the daily counts added`, right: `${count(capture.week.weekly)}, distinct` },
      {
        question: "D7 retention",
        wrong: `${rate(retention.wrong.rate)}, ${retention.wrong.retained} of ${retention.wrong.cohort} by first November day`,
        right: `${rate(retention.right.rate)}, ${retention.right.retained} of ${retention.right.cohort} by signup day`,
      },
    ]}
  />
);

const BROKEN = [
  ["Streams added across artists", "artist totals add to more than the fact's streams", "count totals from the fact, and split royalties by the weights"],
  ["Days cut in UTC", "Los Angeles evenings move to the next day, and a day's count changes with the session time zone", "derive local_date once from the stored zone, and read days only from it"],
  ["Plays counted as streams", "streams equal plays, and royalties rise with skips", "a stream is ms_played of 30,000 or more, from the progress or the end event"],
  ["Plays lost without their start", "a play_id in the events has no fact row; a check over start events alone shows nothing", "infer the start from a later event, and check every play_id in the events"],
  ["Plan keyed by load time", "plays between a change's effective and arrival times sit on the old version", "start versions at effective_at, and mark the days the late change covers"],
  ["A late or resent source row", "plays stay on key -1 after the account arrives, streams stay with the label that sold the track, a snapshot day holds more plays than the play fact, or the cohort and an artist's weighted streams double", "keep each account, plan change, track version and credit once, the copy its source wrote last by its updated_at; mark the days each new or changed plan change, track version or account covers; check that no key names two versions and that each track's weights add to 1"],
  ["A batch chosen by time or by the highest id", "a play's events are in the raw tables but it has no fact row; the check after each build compares the plays of every load not yet checked with the fact", "choose each batch as the loads not yet built, and record them when the build succeeds"],
  ["Raw rows deleted under the build", "a closed day loses plays after a late track or account row, or listeners drop out of the dimension", "keep account, plan, track and credit rows while their listener or track exists, as the dimensions are rebuilt from them; never rebuild a day older than the raw events"],
  ["Keys renumbered on each build", "plays on days not rebuilt join another listener", "give each version its key once, from a key map"],
  ["Late offline plays dropped", "a closed day's streams grow when recounted from the raw events", "rebuild each local day a new batch touches, from all its events"],
  ["A listener asks to be erased", "a resent offline event brings their plays back", "delete them from the raw tables, both facts, the sessions table play_session and dim_user; blank their user_id in the key map key_user, so the key is never given again; keep the erased ids to drop resends, and rebuild any sketch that held them. Per-artist royalty totals stay, as they name no listener. Raw events are kept 13 months, an assumed period"],
  ["Daily counts added", "a weekly count above the month's, or an MAU above the number of accounts", "a distinct count over the period, or merged sketches"],
] as const;

export const Faults = () => (
  <>
    {BROKEN.map(([what, notice, repair]) => (
      <Reveal key={what} label={what}>
        <p>You notice: {notice}.</p>
        <p>Repair: {repair}.</p>
      </Reveal>
    ))}
  </>
);

export const Scale = () => (
  <Rows
    stack={false}
    caption={`Estimated, assuming ${count(ARTISTS)} artists and ${count(PLAYS_A_DAY)} plays a day`}
    rows={[
      { quantity: `Play rows a count from the plays re-reads each day, ${WINDOW_DAYS} days`, value: count(PLAYS_A_DAY * WINDOW_DAYS) },
      { quantity: "Sketches merged per artist for the window", value: String(WINDOW_DAYS) },
      { quantity: "Example: November listeners, exact", value: count(month.mau) },
      { quantity: "Example: one approx_count_distinct", value: `${count(month.mau_approx)}, ${rate(month.approx_error)} high` },
      { quantity: `The same listeners under ${approx.runs} other names`, value: `typical miss ${rate(approx.rms)}, worst ${rate(approx.worst)}` },
    ]}
  />
);
