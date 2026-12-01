// The whole idea in one picture: the signal says look now, the consumer compares ready rows with its own record, and
// only days with every input ready are built (content/claims/e6.md, claim 2 and the publish protocol).
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import type { ArchIconName } from "@/components/icons/brand-icon";

const width = 270;
const height = 140;

function panel(id: string, x: number, title: string, lines: readonly string[], icon: ArchIconName, nextLabel?: string): BoardProps["panels"][number] {
  const content = (
    <HeaderBox width={width} height={height} title={[title]} icon={icon}>
      {lines.map((line, i) => <text key={line} x={14} y={73 + i * 18}>{line}</text>)}
    </HeaderBox>
  );
  return { id, label: `${title}. ${lines.join(" ")}`, x, y: 96, width, height, content, nextLabel };
}

export const signalBoard: BoardDeckProps["boards"][number] = {
  id: "signal", label: "Signal and ready row", caption: "A signal never says which days are ready.",
  content: (
    <Board
      title="Look now, compare, build"
      height={280}
      description="An Airflow asset event says look now. The consumer then reads every ready row newer than its own record, and builds only the days where every input has a ready row."
      panels={[
        panel("signal", 20, "Signal", ["an asset event says", "look now, and not", "which days are ready"], "airflow", "look"),
        panel("compare", 365, "Compare", ["the consumer reads every", "ready row newer than", "its own record"], "job", "ready days"),
        panel("build", 710, "Build", ["days where every input", "has a ready row are built", "and recorded"], "store"),
      ]}
      wires={[
        { id: "to-compare", points: [[290, 166], [365, 166]], label: { text: "look", at: [327, 148] } },
        { id: "to-build", points: [[635, 166], [710, 166]], label: { text: "ready days", at: [672, 148] } },
      ]}
    />
  ),
};
