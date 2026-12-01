// The whole idea in one picture, before any term: one day of rides, a run after it ends, a report that names the day.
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

export const dayBoard: BoardDeckProps["boards"][number] = {
  id: "day", label: "One day", caption: "The run starts after the day it reports, so the report has to name that day.",
  content: (
    <Board
      title="One day, one run"
      height={280}
      footnote={SIMULATED}
      description="Riders ride on 8 March. An Airflow run with four steps is scheduled for 9 March 00:00. The report it sends says ride day 8 March."
      panels={[
        panel("rides", 20, "Rides", ["happen all day", "on 8 March"], "database", "the day ends"),
        panel("run", 365, "Airflow run", ["due 9 March 00:00", "extract, load,", "totals, report"], "airflow", "sends"),
        panel("report", 710, "Revenue report", ["says ride day", "8 March"], "job"),
      ]}
      wires={[
        { id: "ends", points: [[290, 157], [365, 157]] },
        { id: "sends", points: [[635, 157], [710, 157]] },
      ]}
    />
  ),
};
