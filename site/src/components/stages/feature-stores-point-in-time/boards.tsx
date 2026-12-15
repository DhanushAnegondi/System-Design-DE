// Two ideas as small panels: why the store's latest value leaks into training, and how one feature reaches both
// stores. The first board's panels are three views of one payment, not steps, so no arrow joins them (AR-8).
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { capture, ex, n } from "./scenes";

const width = 270;
const [left, middle, right] = [10, 365, 720];

function panel(x: number, label: string, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  const height = 168;
  const content = (
    <HeaderBox width={width} height={height} title={[label]}>
      {lines.map((line, i) => <text key={line} x={12} y={80 + i * 22}>{line}</text>)}
    </HeaderBox>
  );
  return { id: label, label, x, y: 64, width, height, nextLabel, content };
}

const flow = [
  { id: "materialize", points: [[280, 148], [365, 148]] },
  { id: "read", points: [[635, 148], [720, 148]] },
] as const;

const day1 = capture.per_day[0];

// The first board is the default one: it shows the trap before it names the fix.
export const featureBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "latest-leaks", label: "The latest value leaks", caption: "A training row must get the value the model could have read at that moment, not the value the store holds now.",
    content: (
      <Board title="The latest value leaks" height={280} description={`The payment at ${ex.ts} was fraud. The store held ${ex.as_of_created.value} then. At midnight it holds ${ex.latest.value}, written after the fraud.`} panels={[
        panel(left, `Payment ${ex.ts}`, [`${ex.card_id}`, "labelled fraud"]),
        panel(middle, `Store at ${ex.ts}`, [`count ${ex.as_of_created.value}`, `row of ${ex.as_of_created.event}`]),
        panel(right, "Store at midnight", [`count ${ex.latest.value}`, `row of ${ex.latest.event},`, "after the payment"]),
      ]} />
    ),
  },
  {
    id: "two-stores", label: "One feature, two stores", caption: "The offline store keeps every version for training; the online store keeps the newest per card for scoring.",
    content: (
      <Board title="One feature, two stores" height={280} wires={flow} description={`Day 1 wrote ${n(capture.feature_rows_day1)} rows offline. The online store kept one per card, ${n(capture.online_keys_at_midnight)} keys, and the scoring service reads it.`} panels={[
        panel(left, "Offline store", ["every version:", `${n(capture.feature_rows_day1)} rows on day 1`], "Newest per card"),
        panel(middle, "Online store", ["one row per card:", `${n(capture.online_keys_at_midnight)} keys`], "Read"),
        panel(right, "Scoring service", ["reads one card,", `${n(day1.payments)} reads a day`]),
      ]} />
    ),
  },
];
