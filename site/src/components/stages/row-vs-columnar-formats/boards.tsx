// Two ideas as panels: the same rides kept two ways, then how rows land and columns are served. The two layouts are
// alternatives, so no arrow joins them (AR-8); the second board's arrows pass through the converter that writes.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { COLUMNS, lines } from "./scenes";

function panel(x: number, width: number, label: string, body: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  const height = 70 + body.length * 22;
  const content = (
    <HeaderBox width={width} height={height} title={[label]}>
      {body.map((line, i) => <text key={i} x={12} y={76 + i * 22}>{line}</text>)}
    </HeaderBox>
  );
  return { id: label, label, x, y: 64, width, height, nextLabel, content };
}

const stored = (layout: "row" | "column") => lines(layout).map((line) => line.cells.map((c) => c.value).join("  "));

const flow = [
  { id: "read", points: [[280, 132], [365, 132]] },
  { id: "write", points: [[635, 132], [720, 132]] },
] as const;

export const formatBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "two-ways", label: "Same rides, two ways", caption: "Each line is kept together. By row a line is a ride; by column a line is one field of every ride.",
    content: (
      <Board title="Same rides, two ways" height={260} description={`Three rides with ${COLUMNS.join(", ")}. By row: ${stored("row").join("; ")}. By column: ${stored("column").join("; ")}.`} panels={[
        panel(170, 300, "By row", stored("row")),
        panel(530, 300, "By column", stored("column")),
      ]} />
    ),
  },
  {
    id: "land-serve", label: "Land, then serve", caption: "When you need both patterns, keep the files that arrived and build a columnar copy from them.",
    content: (
      <Board title="Land, then serve" height={220} wires={flow} description="A converter reads raw files of whole rides and writes a columnar table, with a receipt for each file. Finance adds up the fare column of that table." panels={[
        panel(10, 270, "Raw files", ["whole rides,", "kept exactly", "as delivered"], "Read"),
        panel(365, 270, "Converter", ["writes columns", "and a receipt", "for each file"], "Write"),
        panel(720, 270, "Columnar table", ["finance adds up", "the fare column", "from here"]),
      ]} />
    ),
  },
];
