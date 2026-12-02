// The three joins as three small boards: what comes in, what is asked, what comes out. Values from the simulation.
import type { ReactNode } from "react";
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { asked, asOf, capture, late, paid, time } from "./scenes";
import { SIMULATED } from "@/components/proto/readouts/simulated";

const width = 288;
const [left, middle, right] = [20, 356, 692];

function panel(x: number, label: string, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  const content: ReactNode = (
    <HeaderBox width={width} height={168} title={[label]}>
      {lines.map((line, i) => <text key={line} x={12} y={80 + i * 22}>{line}</text>)}
    </HeaderBox>
  );
  return { id: label, label, x, y: 64, width, height: 168, nextLabel, content };
}

const thread = [
  { id: "first", points: [[308, 148], [356, 148]] },
  { id: "second", points: [[644, 148], [692, 148]] },
] as const;

const board = (title: string, description: string, panels: BoardProps["panels"]) => (
  <Board title={title} height={280} footnote={SIMULATED} description={description} panels={panels} wires={thread} />
);

const ride = [`zone ${late.zone}, ${late.minutes} minutes`, `ended ${time(late.ended)}`, `handled ${time(late.handled)}`];
const versions = capture.prices.map((p) => `${p.cents_per_minute} from ${time(p.valid_from)}`);

export const joinBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "static", label: "Price now", caption: "Ask for the price as it is when the ride is handled.",
    content: board("Static: the price now", `Ride ${late.ride} is handled at ${time(late.handled)} and gets the price of that moment, ${asked.cents_per_minute} cents a minute.`, [
      panel(left, `Ride ${late.ride}`, ride, "Ask now"),
      panel(middle, "Price table", [`now ${asked.cents_per_minute} cents`, "no history kept"], "Join"),
      panel(right, "Priced ride", [`${asked.cents} cents`, "price at handling"]),
    ]),
  },
  {
    id: "temporal", label: "Price then", caption: "Ask for the price that was true when the ride ended.",
    content: board("Temporal: the price then", `Ride ${late.ride} ended at ${time(late.ended)} and gets the version in force then, ${asOf.cents_per_minute} cents a minute.`, [
      panel(left, `Ride ${late.ride}`, ride, `As of ${time(late.ended)}`),
      panel(middle, "Price versions", versions, "Join"),
      panel(right, "Priced ride", [`${asOf.cents} cents`, "price at ride end"]),
    ]),
  },
  {
    id: "streaming", label: "Payment match", caption: "Match a ride to a payment made within 10 minutes of its end.",
    content: board("Streaming: payment time", `Ride ${late.ride} ended at ${time(late.ended)} and was paid at ${paid}, within the 10 minutes allowed after it.`, [
      panel(left, "Two streams", [`ride ${late.ride} ended ${time(late.ended)}`, `payment at ${paid}`], "Within 10 min"),
      panel(middle, "Match", ["same ride ID", "10 minutes after", "both ends counted"], "Emit"),
      panel(right, "Result", [`${late.ride} was paid`, `at ${paid}`]),
    ]),
  },
];
