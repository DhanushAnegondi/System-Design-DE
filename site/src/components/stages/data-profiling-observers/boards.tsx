// Two ideas as small panels: where an observer can stand, and what a rule about one row cannot see.
// The second pair are two views of one file, not steps, so no arrow joins them (AR-8).
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { money, profile } from "./scenes";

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
  { id: "pass", points: [[280, 148], [365, 148]] },
  { id: "later", points: [[635, 148], [720, 148]] },
] as const;

const cents = profile("d8-cents");

// The first board is the default one: it shows why to profile before it names the observers.
export const profileBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "row-or-file", label: "Row or file", caption: "Every row can be legal while the file is wrong. A profile looks at the file.",
    content: (
      <Board title="Row or file" height={280} description={`A rule about one row sees that each ride has a fare. A profile of the same file sees a middle fare of ${money(cents.middle)} where the usual is ${money(cents.usualFare)}.`} panels={[
        panel(180, "One row at a time", ["each ride has", "a fare, so every", "row passes"]),
        panel(550, "The whole file", [`middle fare ${money(cents.middle)},`, `usual ${money(cents.usualFare)},`, "so it is held"]),
      ]} />
    ),
  },
  {
    id: "places", label: "Two places to look", caption: "One observer stands before readers and can stop a batch. The other looks back at what they already have.",
    content: (
      <Board title="Two places to look" height={280} wires={flow} description="An online observer profiles the staged batch and publishes it or holds it. Published rides are what readers see. An offline observer profiles them again later." panels={[
        panel(left, "Online observer", ["profiles the batch,", "then holds it or", "lets it through"], "Publish"),
        panel(middle, "Published rides", ["what readers", "can see"], "Look again"),
        panel(right, "Offline observer", ["profiles them", "later, on its own", "schedule"]),
      ]} />
    ),
  },
];
