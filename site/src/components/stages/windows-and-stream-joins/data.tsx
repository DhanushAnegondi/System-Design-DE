// The window drawing, the join table, the estimates, the failures and the follow-ups. Wording is content/claims/c6.md.
import { Reveal } from "@/components/page/reveal";
import { at, clock, counts, held, matched, matches, RIDES, type Mode } from "./rules";

const n = (value: number) => value.toLocaleString("en-US");
const ENDS = RIDES.map((r) => r.ended);

const x = (t: number) => 26 + (t - at(7, 55)) * 10.4;
const SHAPES = [
  { name: "Tumbling", note: "side by side", top: 48, windows: counts(ENDS, 10, 10), lanes: 1 },
  { name: "Sliding", note: "every 5 min, so they overlap", top: 100, windows: counts(ENDS, 10, 5), lanes: 2 },
];

export function WindowShapes() {
  const label = SHAPES.map((s) => `${s.name}: ${s.windows.map(([start, count]) => `${clock(start)} holds ${count}`).join(", ")}.`).join(" ");
  return (
    <figure className="mx-auto my-6 max-w-[30rem]">
      <svg viewBox="0 0 340 176" className="block w-full" role="img" aria-label={label}>
        <text x={4} y={12} className="fill-muted-foreground font-mono text-[11px]">four ride ends</text>
        {ENDS.map((t) => <circle key={t} cx={x(t)} cy={24} r={5} className="fill-ink" />)}
        {SHAPES.map((shape) => (
          <g key={shape.name}>
            <text x={4} y={shape.top - 6} className="fill-ink font-mono text-[11px]">{`${shape.name}: ${shape.note}`}</text>
            {shape.windows.map(([start, count], i) => {
              const y = shape.top + (i % shape.lanes) * 24;
              return (
                <g key={start}>
                  <rect x={x(start) + 1} y={y} width={102} height={20} rx={6} className="fill-plate stroke-edge" />
                  <text x={x(start) + 52} y={y + 14} textAnchor="middle" className="fill-ink font-mono text-[11px]">{`${count} ride${count === 1 ? "" : "s"}`}</text>
                </g>
              );
            })}
          </g>
        ))}
        {[0, 10, 20].map((minute) => (
          <text key={minute} x={x(at(8, minute))} y={166} textAnchor="middle" className="fill-muted-foreground font-mono text-[11px]">{clock(at(8, minute))}</text>
        ))}
      </svg>
    </figure>
  );
}

const MODES: readonly Mode[] = ["window", "interval", "regular"];

export const JoinTable = () => (
  <table aria-label="Four rides under three joins" className="mt-4 w-full text-left">
    <thead>
      <tr>
        {["Ride", "Window", "Interval", "Regular"].map((head) => <th key={head} className="pr-2 text-left">{head}</th>)}
      </tr>
    </thead>
    <tbody>
      {RIDES.map((ride) => (
        <tr key={ride.id}>
          <td className="py-1 pr-2 align-top">
            {ride.id}
            <span className="block text-mono-sm text-muted-foreground">{`${clock(ride.ended)}, ${ride.paid === null ? "no payment" : `paid ${clock(ride.paid)}`}`}</span>
          </td>
          {MODES.map((mode) => (
            <td key={mode} className="py-1 pr-2 align-top">{matches(mode, ride) ? "match" : mode === "window" && ride.paid !== null ? "missed" : "no"}</td>
          ))}
        </tr>
      ))}
      <tr className="font-semibold">
        <td className="py-1 pr-2">Matched</td>
        {MODES.map((mode) => <td key={mode} className="py-1 pr-2">{matched(mode)}</td>)}
      </tr>
    </tbody>
  </table>
);

export function Sizes() {
  const [rate, reach, behind, further, bytes, day] = [100, 600, 120, 3600, 200, 86_400];
  const rows = [
    ["Rides, normal day", reach + behind],
    ["Payments, normal day", behind],
    ["Rides, payment watermark 1 hour further behind", reach + behind + further],
    ["Rides, no time rule, after one day", day],
  ] as const;
  const size = (count: number) => {
    const mb = (count * bytes) / 1e6;
    return mb < 1000 ? `${n(mb)} MB` : `about ${(mb / 1000).toFixed(1)} GB`;
  };
  return (
    <>
      <p>
        Estimated, assuming {rate} rides and {rate} payments a second, {bytes} bytes a row, both inputs&apos; watermarks {behind / 60} minutes behind, and a row held until the watermark passes its latest possible partner. Engine overhead is not counted.
      </p>
      <p>
        A ride waits for a payment up to {reach / 60} minutes after it, plus the {behind / 60} minute lag: <code>{reach} + {behind} = {reach + behind} s</code>. A payment only looks backwards, so it waits for the lag alone.
      </p>
      <table aria-label="Rows the job holds" className="mt-4 w-full text-left">
        <thead>
          <tr>
            <th className="pr-3 text-left">Case</th>
            <th className="pr-3 text-left">Held</th>
            <th className="text-left">Size</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, seconds]) => (
            <tr key={name}>
              <td className="py-1 pr-3 align-top">{name}</td>
              <td className="py-1 pr-3 align-top">{n(held(rate, seconds))} rows</td>
              <td className="py-1 align-top">{size(held(rate, seconds))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        The first thing to watch is how far the slower input&apos;s watermark lags: an hour more makes the ride side six times bigger. With no time rule the number never stops growing.
      </p>
    </>
  );
}

const BROKEN = [
  [
    "The payment feed stops or lags",
    "Join output thins or stops, state and checkpoint size climb, and the watermark is stuck.",
    "Restore the feed and check its lag and which offsets are still kept. Pairs can still match if their times meet the rule and the rows are available. If Flink had set the quiet input aside as idle, the watermark may have moved on and some rides may be gone: reconcile the period from the raw feeds before calling any ride unpaid.",
  ],
  [
    "A payment arrives later than the rule allows, like r3",
    "The nightly count of rides paid late.",
    "Ask finance whether the rule is wrong. Widen it and pay for the extra state, or keep it.",
  ],
  [
    "A time to live removed a ride before its payment",
    "The nightly job finds payments whose ride the stream never matched.",
    "Use a longer time to live, or an interval join if a time rule exists.",
  ],
  [
    "The same payment is sent twice, or comes back changed",
    "The unique keys refuse a second row, the resend count rises and the raw writer records conflicts.",
    "A true repeat needs nothing. The raw writer stores changed content for review, even a new time too far from the ride to match, and the ride's status stays provisional.",
  ],
  [
    "Sliding window results are added up, or a pair is counted once per window",
    "Totals come out above the raw count.",
    "Use tumbling windows for totals. Deduplicate pairs on ride id and payment id, keeping the window start and end if each window is counted.",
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
  ["Why not just use a regular join?", "Its state has no end. A time to live buys memory back at the risk of wrong results.", "It is the simplest, and Flink handles it."],
  ["When can the job forget a ride?", "I plan on the common watermark of the active inputs passing the ride's end plus 10 minutes. When it is really cleared depends on the operator.", "After 10 minutes on the clock."],
  ["How do you find unpaid rides?", "An outer join where the engine and the join form support it, or a batch reconciliation. Either way, a late payment can still follow.", "The inner join output shows them."],
  ["State grew overnight. Where do you look?", "The slower input's watermark first, then how many keys and rows are arriving.", "Add memory."],
  ["Sliding or tumbling for a revenue total?", "Tumbling. Sliding windows count each ride more than once.", "Sliding, it looks smoother."],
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
