// The whole idea in one picture: a batch, five checks, a verdict.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import type { ArchIconName } from "@/components/icons/brand-icon";

const width = 270;
const height = 122;

function panel(id: string, x: number, title: string, lines: readonly string[], icon: ArchIconName, nextLabel?: string): BoardProps["panels"][number] {
  const content = (
    <HeaderBox width={width} height={height} title={[title]} icon={icon}>
      {lines.map((line, i) => <text key={line} x={14} y={73 + i * 18}>{line}</text>)}
    </HeaderBox>
  );
  return { id, label: `${title}. ${lines.join(" ")}`, x, y: 96, width, height, content, nextLabel };
}

export const checkBoard: BoardDeckProps["boards"][number] = {
  id: "checks", label: "Batch, checks, verdict", caption: "A batch is counted five ways, then judged.",
  content: (
    <Board
      title="From a batch to a verdict"
      height={280}
      description="A manifest lists what was sent and a load record says the rows are stored. Only then do five checks count failing rows, and each gives a verdict."
      panels={[
        panel("batch", 20, "Batch", ["the manifest lists the", "rides; a load record", "says all are stored"], "database", "then"),
        panel("checks", 365, "Five checks", ["complete, unique, valid,", "consistent and fresh:", "each counts failing rows"], "job", "then"),
        panel("verdict", 710, "Verdict", ["pass, fail, waiting or", "not evaluated, never a", "pass on no input"], "alert"),
      ]}
      wires={[
        { id: "to-checks", points: [[290, 157], [365, 157]], label: { text: "then", at: [327, 86] } },
        { id: "to-verdict", points: [[635, 157], [710, 157]], label: { text: "then", at: [672, 86] } },
      ]}
    />
  ),
};
