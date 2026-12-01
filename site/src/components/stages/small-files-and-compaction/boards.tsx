// Compaction and cleanup drawn once (content/claims/a7.md, PQ-8): two separate jobs, and storage drops only after
// the second.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";

const width = 288;

function panel(x: number, label: string, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  const content = (
    <HeaderBox width={width} height={112} title={[label]}>
      {lines.map((line, i) => <text key={line} x={12} y={78 + i * 22}>{line}</text>)}
    </HeaderBox>
  );
  return { id: label, label, x, y: 92, width, height: 112, nextLabel, content };
}

const steps = [
  { id: "compact", points: [[308, 148], [356, 148]] },
  { id: "clean", points: [[644, 148], [692, 148]] },
] as const;

export const compactionBoards: [BoardDeckProps["boards"][number]] = [
  {
    id: "clean", label: "Compact, then clean", caption: "Compaction changes which files are read. Cleanup is the separate job that deletes the old ones.",
    content: (
      <Board title="Compact, then clean" height={250} wires={steps} description="After 30 small appends, 30 files are live and 30 are stored. Compaction makes 3 files live while 33 stay stored. Cleanup of a copy left 3 stored, and the version from before compaction could no longer be read." panels={[
        panel(20, "30 small files", ["30 live", "30 on storage"], "Compact"),
        panel(356, "Compacted", ["3 live", "33 on storage"], "Clean up"),
        panel(692, "Cleaned copy", ["3 live", "3 on storage"]),
      ]} />
    ),
  },
];
