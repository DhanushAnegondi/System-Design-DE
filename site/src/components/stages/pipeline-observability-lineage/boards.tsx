// The whole idea in one picture: one row per attempt, three queries over the rows, one alert.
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

export const runBoard: BoardDeckProps["boards"][number] = {
  id: "runs", label: "Row, queries, alert", caption: "Write the row first, then ask it three questions.",
  content: (
    <Board
      title="From a run row to one alert"
      height={280}
      description="Every attempt writes its own row before the work starts. Three queries over those rows find silent runs, list what is downstream and open an alert. One alert stands for one problem."
      panels={[
        panel("row", 20, "One row", ["for each attempt, written", "before the work starts,", "finished once"], "job", "then"),
        panel("queries", 365, "Three queries", ["silent runs, what is", "downstream, and which", "failures need an alert"], "database", "then"),
        panel("alert", 710, "One alert", ["opened once for each", "job and day, sent, then", "closed on success"], "alert"),
      ]}
      wires={[
        { id: "to-queries", points: [[290, 157], [365, 157]], label: { text: "then", at: [327, 86] } },
        { id: "to-alert", points: [[635, 157], [710, 157]], label: { text: "then", at: [672, 86] } },
      ]}
    />
  ),
};
