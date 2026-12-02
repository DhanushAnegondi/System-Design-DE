// The file drawn once (content/claims/a1.md, PQ-8): where a read starts, then how one row group nests.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";

const width = 288;

type Extra = { height?: number; nextLabel?: string; phone?: BoardProps["panels"][number]["phone"] };

function panel(x: number, y: number, label: string, lines: readonly string[], { height = 112, nextLabel, phone }: Extra = {}): BoardProps["panels"][number] {
  const content = (
    <HeaderBox width={width} height={height} title={[label]}>
      {lines.map((line, i) => <text key={line} x={12} y={78 + i * 22}>{line}</text>)}
    </HeaderBox>
  );
  return { id: label, label, x, y, width, height, nextLabel, content, phone };
}

const first = ["starts at byte 816", "608 bytes"] as const;
const fourth = ["starts at byte 5,346", "604 bytes"] as const;

// A phone stacks the panels under one arrow, so both chunks share the panel it points at.
const bothChunks = {
  width,
  height: 196,
  content: (
    <HeaderBox width={width} height={196} title={["Two fare_cents chunks"]}>
      {[["Group 1", ...first], ["Group 4", ...fourth]].flatMap(([group, ...lines], chunk) =>
        [group, ...lines].map((line, i) => (
          <text key={`${group} ${line}`} x={12} y={74 + chunk * 66 + i * 20} fontWeight={i === 0 ? 600 : undefined}>{line}</text>
        )),
      )}
    </HeaderBox>
  ),
};

// From the footer's right edge to each chunk it points at.
const starts = [
  { id: "first", points: [[368, 184], [632, 120]] },
  { id: "fourth", points: [[368, 184], [632, 248]] },
] as const;

const nest = [
  { id: "chunk", points: [[308, 148], [356, 148]] },
  { id: "page", points: [[644, 148], [692, 148]] },
] as const;

export const fileBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "end", label: "Read from the end", caption: "The footer sits after the data and says where every column chunk starts.",
    content: (
      <Board title="Read from the end" height={330} wires={starts} description="The footer at the end of the file holds where each column chunk starts. Two of the six fare_cents chunks are shown: group 1 starts at byte 816 and is 608 bytes, group 4 starts at byte 5,346 and is 604 bytes." panels={[
        panel(80, 120, "Footer, 3,621 bytes", ["where chunks start", "then length and PAR1"], { height: 128, nextLabel: "Points to" }),
        panel(632, 64, "Group 1 fare_cents", first, { phone: bothChunks }),
        panel(632, 192, "Group 4 fare_cents", fourth, { phone: null }),
      ]} />
    ),
  },
  {
    id: "nest", label: "Group, chunk, page", caption: "A row group holds one chunk for each column, and a chunk is cut into pages.",
    content: (
      <Board title="Group, chunk, page" height={250} wires={nest} description="A row group is a slice of rows. It holds one column chunk for each column, stored in one piece. A column chunk is divided into pages, and encoding and compression apply to each page." panels={[
        panel(20, 92, "Row group", ["a slice of rows,", "here 100 rides"], { nextLabel: "Holds" }),
        panel(356, 92, "Column chunk", ["one column of that", "slice, in one piece"], { nextLabel: "Cut into" }),
        panel(692, 92, "Page", ["encoded and", "compressed alone"]),
      ]} />
    ),
  },
];
