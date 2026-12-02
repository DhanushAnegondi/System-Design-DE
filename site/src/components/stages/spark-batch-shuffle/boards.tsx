// The whole shape in one picture, before any setting: one job, a read stage, the shuffle, a stage that groups.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { SIMULATED } from "@/components/proto/readouts/simulated";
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

export const jobBoard: BoardDeckProps["boards"][number] = {
  id: "job", label: "One job", caption: "One request for a result becomes a job with stages and tasks. Shown before adaptive execution, with one exchange.",
  content: (
    <Board
      title="One job, two stages"
      height={280}
      footnote={SIMULATED}
      description="A simple picture before adaptive execution, with one exchange. Writing the report starts one job. Stage 1 reads the ride files in about 320 tasks. A shuffle moves rows by station. Stage 2 works out each station in about 200 tasks and writes the day."
      panels={[
        panel("read", 20, "Stage 1", ["about 320 tasks", "read the files, keep", "completed rides"], "spark", "shuffle"),
        panel("group", 365, "Stage 2", ["about 200 tasks", "rides and revenue", "for each station"], "spark", "writes"),
        panel("report", 710, "Day's report", ["300 stations", "yesterday only"], "iceberg"),
      ]}
      wires={[
        { id: "shuffle", points: [[290, 157], [365, 157]], label: { text: "shuffle", at: [327, 86] } },
        { id: "writes", points: [[635, 157], [710, 157]], label: { text: "writes", at: [672, 86] } },
      ]}
    />
  ),
};
