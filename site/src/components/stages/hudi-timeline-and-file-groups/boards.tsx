// The same two refunds drawn for each table type (content/claims/a4.md, PQ-8). One board per type: the types are
// alternatives, so no wire runs between them (AR-8).
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { SIMULATED } from "@/components/proto/readouts/simulated";

const width = 288;

function panel(x: number, label: string, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  return {
    id: label, label, x, y: 64, width, height: 132, nextLabel,
    content: (
      <HeaderBox width={width} height={132} title={[label]}>
        {lines.map((line, i) => <text key={line} x={12} y={78 + i * 21}>{line}</text>)}
      </HeaderBox>
    ),
  };
}

const wires = [
  { id: "one", points: [[308, 130], [356, 130]] },
  { id: "two", points: [[644, 130], [692, 130]] },
] as const;

type Story = { title: string; description: string; panels: BoardProps["panels"] };

const board = ({ title, description, panels }: Story) => (
  <Board title={title} height={244} footnote={SIMULATED} description={description} panels={panels} wires={wires} />
);

export const typeBoards: BoardDeckProps["boards"] = [
  {
    id: "cow", label: "Copy-on-write", caption: "Each refund writes the whole base file again, so a reader opens one file.",
    content: board({
      title: "Copy-on-write: two refunds",
      description: "The first write makes base file v1, where ride r2 costs 600. A refund to 300 writes a new base file v2. A refund to 0 writes a new base file v3. Older files stay until cleaning removes them.",
      panels: [
        panel(20, "First write", ["base v1: r2 600"], "refund"),
        panel(356, "Refund to 300", ["base v2: r2 300", "v1 kept for now"], "refund"),
        panel(692, "Refund to 0", ["base v3: r2 0", "v1, v2 kept for now"]),
      ],
    }),
  },
  {
    id: "mor", label: "Merge-on-read", caption: "Each refund is noted in a small log, and compaction merges the notes later.",
    content: board({
      title: "Merge-on-read: two refunds",
      description: "The first write makes base file v1, where ride r2 costs 600. The refunds to 300 and to 0 are added as log 1 and log 2. Compaction then writes base file v2 with r2 at 0, and the older files stay until cleaning removes them.",
      panels: [
        panel(20, "First write", ["base v1: r2 600"], "refunds"),
        panel(356, "Two refunds", ["base v1: r2 600", "log 1: r2 300", "log 2: r2 0"], "compact"),
        panel(692, "Compaction", ["base v2: r2 0", "old files kept for now"]),
      ],
    }),
  },
];
