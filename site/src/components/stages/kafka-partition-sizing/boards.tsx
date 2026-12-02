// Two ideas, each a short path: a ride's events stay together, and a busy station piles up on one consumer.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";

const WIDTH = 270;

function panel(x: number, label: string, body: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  const height = 70 + body.length * 22;
  const content = (
    <HeaderBox width={WIDTH} height={height} title={[label]}>
      {body.map((line, i) => <text key={i} x={12} y={76 + i * 22}>{line}</text>)}
    </HeaderBox>
  );
  return { id: label, label, x, y: 64, width: WIDTH, height, nextLabel, content };
}

const flow = [
  { id: "first", points: [[280, 132], [365, 132]] },
  { id: "second", points: [[635, 132], [720, 132]] },
] as const;

export const sizingBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "same-key", label: "Same key, same partition", caption: "Events of ride r7 share a key, so they land in one partition and are read in the order written.",
    content: (
      <Board title="Same key, same partition" height={220} wires={flow} description="The unlocked, locked and paid events of ride r7 go to one partition, and one consumer of the group reads that partition in the order written." panels={[
        panel(10, "Ride r7", ["unlocked", "locked", "paid"], "key r7"),
        panel(365, "One partition", ["keeps them in", "the order", "they were written"], "read"),
        panel(720, "One consumer", ["of the group", "reads this", "partition"]),
      ]} />
    ),
  },
  {
    id: "hot", label: "A hot station", caption: "More consumers do not help: the busy partition still has only one of them.",
    content: (
      <Board title="A hot station" height={220} wires={flow} description="With station id as the key, station S1 sends 30% of events to one partition, which gets about 3,292 a second while its one consumer handles 1,000." panels={[
        panel(10, "Station S1", ["30% of events,", "keyed by", "station id"], "key S1"),
        panel(365, "Its partition", ["gets about", "3,292 events", "a second"], "read"),
        panel(720, "Its one consumer", ["handles 1,000,", "so about 2,292", "a second pile up"]),
      ]} />
    ),
  },
];
