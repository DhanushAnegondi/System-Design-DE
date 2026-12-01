// The whole idea in one picture: an expectation written ahead, a count of what ran, a verdict.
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

export const freshnessBoard: BoardDeckProps["boards"][number] = {
  id: "expect", label: "Expect, count, verdict", caption: "Start from what you expected, not from what ran.",
  content: (
    <Board
      title="From an expectation to a verdict"
      height={280}
      description="A row written ahead says a data day is due by a time. The checker counts the successful runs known at a stated time, and a day with none gives an empty answer. The verdict says on time or late, and normal or short."
      panels={[
        panel("expect", 20, "Expect", ["a row written ahead says", "this day is due by 03:00,", "before anyone loads it"], "database", "then"),
        panel("count", 365, "Count", ["successful runs known at", "a stated time; none gives", "an empty answer, not 0"], "job", "then"),
        panel("verdict", 710, "Verdict", ["on time or late, normal", "or short; a day never", "run is missing, not 0"], "alert"),
      ]}
      wires={[
        { id: "to-count", points: [[290, 157], [365, 157]], label: { text: "then", at: [327, 86] } },
        { id: "to-verdict", points: [[635, 157], [710, 157]], label: { text: "then", at: [672, 86] } },
      ]}
    />
  ),
};
