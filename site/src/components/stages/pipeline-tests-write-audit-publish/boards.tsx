// The whole idea in one picture: write where nobody looks, check exactly that, switch in one step.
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

export const publishBoard: BoardDeckProps["boards"][number] = {
  id: "publish", label: "Write, audit, publish", caption: "Check what you will publish before readers can see it.",
  content: (
    <Board
      title="From a write to a published day"
      height={280}
      description="Each attempt writes into its own staging place that readers do not read. The audit checks exactly those rows against the manifest. One publish step then makes the day visible on main."
      panels={[
        panel("write", 20, "Write", ["into a staging place", "of its own; readers", "do not read it"], "job", "then"),
        panel("audit", 365, "Audit", ["the stored rows against", "the manifest, then the", "checks, on staging"], "alert", "then"),
        panel("publish", 710, "Publish", ["one step makes the day", "visible on main, all", "of it or none"], "database"),
      ]}
      wires={[
        { id: "to-audit", points: [[290, 157], [365, 157]], label: { text: "then", at: [327, 86] } },
        { id: "to-publish", points: [[635, 157], [710, 157]], label: { text: "then", at: [672, 86] } },
      ]}
    />
  ),
};
