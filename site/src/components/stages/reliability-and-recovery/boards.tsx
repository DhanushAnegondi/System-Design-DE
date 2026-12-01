// The whole idea in one picture: set an objective, alert on how fast it burns, restore beside and check.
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

export const recoveryBoard: BoardDeckProps["boards"][number] = {
  id: "objective", label: "Objective, alert, restore", caption: "A backup you have not restored and queried is a hope.",
  content: (
    <Board
      title="From an objective to a restore"
      height={280}
      description="An objective says how late a table may be and how much it may lose. A burn alert fires when the allowed bad time is used too fast. A restore goes beside the live data, is checked by querying it, and only then replaces it."
      panels={[
        panel("objective", 20, "Objective", ["how late a table may be", "and how much it may lose,", "set before it breaks"], "job", "then"),
        panel("alert", 365, "Alert", ["a fast burn pages a", "person, a slow burn", "opens a ticket"], "alert", "then"),
        panel("restore", 710, "Restore", ["beside the live data,", "checked by a query,", "then cut over"], "database"),
      ]}
      wires={[
        { id: "to-alert", points: [[290, 157], [365, 157]], label: { text: "then", at: [327, 86] } },
        { id: "to-restore", points: [[635, 157], [710, 157]], label: { text: "then", at: [672, 86] } },
      ]}
    />
  ),
};

