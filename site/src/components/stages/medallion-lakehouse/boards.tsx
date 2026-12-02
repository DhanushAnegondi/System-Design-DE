// The whole idea in one picture: three layers, and each hop checks before the next layer is built
// (content/claims/f2.md, "The one idea"). Each arrow is a real read: silver reads bronze, gold reads silver.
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

export const layersBoard: BoardDeckProps["boards"][number] = {
  id: "layers", label: "Three layers", caption: "Each hop checks its rows, and a failing row is set aside with its reason.",
  content: (
    <Board
      title="Raw, validated, curated"
      height={280}
      description="Bronze keeps the rows as they arrived, with their file path. Silver holds one validated row per record and sets failing rows aside in quarantine. Gold holds the figures for reports and is built only after the gate passes."
      panels={[
        panel("bronze", 20, "Bronze, raw", ["rows as they arrived,", "each with its file", "path"], "delta", "reads"),
        panel("silver", 365, "Silver, validated", ["one checked row per", "ride, failing rows in", "quarantine"], "delta", "reads"),
        panel("gold", 710, "Gold, curated", ["figures for reports,", "built only after the", "gate passes"], "delta"),
      ]}
      wires={[
        { id: "to-silver", points: [[290, 166], [365, 166]], label: { text: "reads", at: [327, 148] } },
        { id: "to-gold", points: [[635, 166], [710, 166]], label: { text: "reads", at: [672, 148] } },
      ]}
    />
  ),
};
