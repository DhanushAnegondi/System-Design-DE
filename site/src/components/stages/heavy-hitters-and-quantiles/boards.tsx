import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { frequencies, ms, quantiles, upperDigest, whole } from "./scenes";

function panel(x: number, label: string, lines: string[], nextLabel?: string): BoardProps["panels"][number] {
  const width = 270;
  const height = 152;
  return {
    id: label, label, x, y: 64, width, height, nextLabel,
    content: (
      <HeaderBox width={width} height={height} title={[label]}>
        {lines.map((line, i) => <text key={line} x={12} y={80 + i * 22}>{line}</text>)}
      </HeaderBox>
    ),
  };
}

const wires = [
  { id: "combine", points: [[280, 140], [365, 140]] },
  { id: "read", points: [[635, 140], [720, 140]] },
] as const;

export const summaryBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "local-p99", label: "Local p99s",
    caption: "A partition contributes its sample distribution to the global percentile.",
    content: (
      <Board title="Local p99s" height={260} description="One partition has four times the traffic of the other. The exact combined p99 is above their arithmetic mean." panels={[
        panel(10, "Partition A", [`${whole(quantiles.sizes[0])} requests`, `p99 ${ms(quantiles.local[0])} ms`]),
        panel(365, "Partition B", [`${whole(quantiles.sizes[1])} requests`, `p99 ${ms(quantiles.local[1])} ms`]),
        panel(720, "Global p99", [`Exact ${ms(upperDigest.exact)} ms`, `Mean of p99s ${quantiles.average} ms`]),
      ]} />
    ),
  },
  {
    id: "merge-summaries", label: "Merge summaries",
    caption: "Send the counters, candidate summary and weighted centroids for each closed minute.",
    content: (
      <Board title="Merge summaries" height={260} wires={wires}
        description="Partition workers send state to a reducer, which combines it before returning estimates."
        panels={[
          panel(10, "Sketch locally", [`${frequencies.width} × ${frequencies.depth} count-min grid`, "Candidates and centroids"], "Combine state"),
          panel(365, "Combine state", ["Add matching grid cells", "Union candidate lists", "Merge centroids"], "Read estimates"),
          panel(720, "Read estimates", ["Re-read and rank candidates", "Read p99 from the digest"]),
        ]} />
    ),
  },
];
