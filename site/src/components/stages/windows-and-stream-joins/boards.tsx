// The map of the page in one picture: two streams meet in one join. The stage and the table compare the time rules.
import { Board, BoardArrow, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import type { ArchIconName } from "@/components/icons/brand-icon";

const width = 270;
const height = 122;

function panel(id: string, x: number, y: number, title: string, lines: readonly string[], icon: ArchIconName, nextLabel?: string): BoardProps["panels"][number] {
  const content = (
    <HeaderBox width={width} height={height} title={[title]} icon={icon}>
      {lines.map((line, i) => <text key={line} x={14} y={73 + i * 18}>{line}</text>)}
    </HeaderBox>
  );
  return { id, label: `${title}. ${lines.join(", ")}.`, x, y, width, height, content, nextLabel };
}

// Stacked panels only chain downwards, so a phone gets two inputs forking into the join.
const small = (title: string, line: string) => (
  <HeaderBox width={154} height={height} title={[title]}>
    <text x={14} y={73}>{line}</text>
    <text x={14} y={91}>key: ride id</text>
  </HeaderBox>
);
const fork = (
  <>
    {small("Ride ended", "r2 at 08:09")}
    <g transform="translate(166 0)">{small("Payment", "r2 at 08:11")}</g>
    <BoardArrow points={[[77, height], [110, 188]]} axis="y" label={{ text: "match", at: [76, 158], anchor: "end" }} />
    <BoardArrow points={[[243, height], [210, 188]]} axis="y" label={{ text: "match", at: [244, 158], anchor: "start" }} />
    <g transform="translate(0 188)">
      <HeaderBox width={320} height={height} title={["Join"]} icon="flink">
        <text x={14} y={73}>same id, plus a time rule</text>
        <text x={14} y={91}>keeps rows that wait</text>
      </HeaderBox>
    </g>
  </>
);

export const joinsBoard: BoardDeckProps["boards"][number] = {
  id: "joins", label: "Two streams", caption: "The time rule you write also says how long the job must remember.",
  content: (
    <Board
      title="Two streams, one join"
      height={380}
      description="Ride endings and payments arrive on two streams. A join matches them by ride id and a time rule, and keeps the rows that are still waiting."
      panels={[
        { ...panel("rides", 20, 96, "Ride ended", ["r2 ends at 08:09", "key: ride id"], "kafka", "write"), phone: { width: 320, height: 188 + height, content: fork } },
        { ...panel("payments", 20, 238, "Payment received", ["r2 is paid at 08:11", "key: ride id"], "kafka"), phone: null },
        { ...panel("join", 365, 167, "Join", ["same id, plus a time rule", "keeps rows that wait"], "flink"), phone: null },
        panel("pairs", 710, 167, "Matched pairs", ["one row for each match", "no match, no row"], "postgres"),
      ]}
      wires={[
        { id: "ride-in", points: [[290, 157], [365, 206]] },
        { id: "payment-in", points: [[290, 299], [365, 250]] },
        { id: "out", points: [[635, 228], [710, 228]] },
      ]}
    />
  ),
};
