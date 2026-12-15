// The tables of the question; sizes and policy results are computed from rules.ts.
import { Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import { Simulated } from "@/components/proto/readouts/simulated";
import { clock, MOMENTS, SHARES, SIZES, state, VIEWS, type Policy } from "./rules";

const count = (n: number) => n.toLocaleString("en-US");
const millions = (n: number) => (n >= 1e9 ? `${n / 1e9} billion` : n >= 1e6 ? `${n / 1e6} million` : count(n));
// Decimal units: 1 GB is 10^9 bytes.
const gigabytes = (bytes: number) => `${bytes / 1e9} GB`;
// A rate rounded to three figures: 1,157 reads as 1,160.
const rate = (n: number) => count(Number(n.toPrecision(3)));

export const Delays = () => (
  <Rows
    stack={false}
    caption="Estimated: assumed delay shares, steady traffic, 10 million a day"
    rows={SHARES.map(({ share, views }, i) => ({
      "arrives within": ["1 minute", "1 hour", "24 hours", "over a day"][i],
      share: `${share}%`,
      views: millions(views),
    }))}
  />
);

export const Load = () => (
  <Rows
    stack={false}
    caption="Estimated, assuming 10 million views a day, 500 bytes a stored view and 5,000 pages"
    rows={[
      { quantity: "Raw views a day", value: gigabytes(SIZES.bytesADay) },
      { quantity: "Raw, 7 days, before indexes", value: gigabytes(SIZES.bytesAWeek) },
      { quantity: "Live counts, 3 windows a page", value: count(SIZES.liveCounts) },
      { quantity: "Average views a second", value: rate(SIZES.perSecond) },
      { quantity: "Views read by a 3 day recount", value: millions(SIZES.recountRows) },
    ]}
  />
);

export const Scale = () => (
  <Rows
    stack={false}
    caption="Estimated, today and at 10 and 100 times the views; a recount reads 3 days"
    rows={[
      ["today", 1],
      ["10 times", 10],
      ["100 times", 100],
    ].map(([views, t]) => ({
      views,
      "raw/day": gigabytes(SIZES.bytesADay * Number(t)),
      "per s": rate(SIZES.perSecond * Number(t)),
      recount: millions(SIZES.recountRows * Number(t)),
    }))}
  />
);

const NAMES: [Policy, string][] = [
  ["drop", "Drop"],
  ["lateness", "5 min late"],
  ["repair", "Repair"],
];

export const Policies = () => {
  // 11:03 is the first answer; the last number is reached when the moment that last changed it happened.
  const first = MOMENTS.indexOf("v3") + 1;
  const rows = NAMES.map(([policy, name]) => {
    const all = MOMENTS.map((_, i) => state(policy, i + 1));
    const last = all[all.length - 1].readers;
    // Nothing is answered before 11:03, even where the count is already complete.
    const at = Math.max(first - 1, all.findIndex((s) => s.readers === last));
    const lastCount = parseInt(last, 10);
    const stored = VIEWS.filter((v) => v.at < 60).length;
    // A close that follows v6 has no clock time of its own, so it is named by what it follows.
    const when = MOMENTS[at] === "close" ? `after ${clock(VIEWS.find((v) => v.id === MOMENTS[at - 1])!.arrives)}` : `at ${clock(VIEWS.find((v) => v.id === MOMENTS[at])!.arrives)}`;
    return { policy: name, [`at ${clock(VIEWS.find((v) => v.id === MOMENTS[first - 1])!.arrives)}`]: `${parseInt(all[first - 1].readers, 10)}`, last: `${lastCount} ${when}`, share: `${(lastCount / stored) * 100}%` };
  });
  return (
    <>
      <Simulated />
      <Rows stack={false} caption="What readers get for hour 10:00, which ends with 4 stored views" rows={rows} />
    </>
  );
};

export const Tables = () => (
  <Rows
    caption="The tables of one hour"
    rows={[
      { table: "raw_views", "one row is": "an accepted view: page, event_time, received_at, collector_id, receive_slot. Key: event_id" },
      { table: "manifest", "one row is": "a collector's list for one receive slot: version, ids with event-time hour. Key: collector_id, receive_slot" },
      { table: "conflicts, set_aside", "one row is": "an id sent with other content, or left out by a person with a reason. Key: event_id" },
      { table: "hour_status", "one row is": "an hour: state, input_version, published_version, cutoff, checked_at. Key: hour" },
      { table: "hourly_views", "one row is": "a page's views in an hour, written by the close job. Key: page, hour" },
    ]}
  />
);

const BROKEN = [
  ["Late share jumps", "late drops and the gap between live and final numbers rise, as when an app release starts sending in batches", "measure delay by app version; fix the app or widen the lateness; the raw copy reopens the hours and the close recounts them"],
  ["Collector lists stop", "hours stay provisional; a missing slot alert", "restore it. If a list is lost, a person records the decision, which raises the version, and the hour is marked accepted with a known gap, never plain final"],
  ["Raw writer lags or is down", "consumer lag; listed ids missing from raw", "let it catch up before the log's retention passes; the close then recounts. After that, find the views elsewhere or keep the hour provisional"],
  ["Close keeps failing", "on a busy hour, its retry count rises; published_version stays behind", "retry with a growing pause, and close when changes to that hour slow down"],
  ["Wrong phone clock", "rejects rise. A clock up to 5 minutes fast still gets through, and can move the watermark up to 4 minutes ahead, so some late views are dropped from the live count sooner; the close still counts them", "keep refusing at the collector. To recover a refused view, send it with a corrected time through the collector, so it is both listed and stored. A view the collector let through is already stored, so a corrected copy with the same id is a conflict, and the hour stays provisional until a person settles it"],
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
