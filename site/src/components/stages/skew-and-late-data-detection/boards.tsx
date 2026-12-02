// The two kinds of uneven are separate questions, so no arrow joins them (AR-8). The close is one path with two ends.
import { Board, BoardArrow, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";

const width = 288;

function panel(x: number, label: string, lines: readonly string[], { y = 64, height = 168, phone }: { y?: number; height?: number; phone?: BoardProps["panels"][number]["phone"] } = {}): BoardProps["panels"][number] {
  const content = box(width, height, label, lines);
  return { id: label, label, x, y, width, height, phone, content };
}

function box(boxWidth: number, height: number, title: string, lines: readonly string[]) {
  return (
    <HeaderBox width={boxWidth} height={height} title={[title]}>
      {lines.map((line, i) => <text key={line} x={12} y={80 + i * 22}>{line}</text>)}
    </HeaderBox>
  );
}

const branch = [
  { id: "publish", points: [[368, 184], [632, 120]] },
  { id: "hold", points: [[368, 184], [632, 248]] },
] as const;

// Stacked, one arrow under the next would read as publish then hold. So the first panel redraws the whole fork.
const fork = {
  width,
  height: 282,
  content: (
    <>
      {box(width, 112, "Lock, then read ids", ["one set of ids", "is it the usual size?"])}
      <BoardArrow points={[[144, 112], [69, 170]]} axis="y" />
      <BoardArrow points={[[144, 112], [219, 170]]} axis="y" />
      <g transform="translate(0 170)">{box(138, 112, "Passes: publish", ["day and id list"])}</g>
      <g transform="translate(150 170)">{box(138, 112, "Fails: hold", ["a hold row", "is saved"])}</g>
    </>
  ),
};

export const skewBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "kinds", label: "Two kinds of uneven", caption: "One compares a day with its past. The other compares stations with each other, inside one day.",
    content: (
      <Board title="Two kinds of uneven" height={280} description="Uneven in time: Tuesday 24 November has 20 events where earlier Tuesdays had about 40. Uneven across stations: on that same day station S1 sent 12 events and station S5 sent none." panels={[
        panel(160, "Uneven in time", ["24 Nov: 20 events", "usual Tuesday: 40"]),
        panel(552, "Uneven across stations", ["S1 sent 12 of them", "S5 sent none"]),
      ]} />
    ),
  },
  {
    id: "close", label: "Inside the close", caption: "When the check passes, the set that was judged is published. When it fails, a hold row is saved and the day stays open.",
    content: (
      <Board title="Inside the close" height={330} wires={branch} description="The close takes the day's lock, reads the day's event ids once and judges that set. If it passes, the day and its ids are published. If not, a hold row is saved and the day stays open." panels={[
        panel(80, "Lock, then read ids", ["one set of ids", "is it the usual size?"], { y: 100, phone: fork }),
        // Drawn inside the fork when stacked.
        panel(632, "Passes: publish", ["day and id list"], { height: 112, phone: null }),
        panel(632, "Fails: hold", ["a hold row is saved"], { y: 192, height: 112, phone: null }),
      ]} />
    ),
  },
];
