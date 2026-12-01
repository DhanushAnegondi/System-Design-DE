// The whole idea in one picture: one contract, two readers, and what each does with a change.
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
export const contractBoard: BoardDeckProps["boards"][number] = {
  id: "contract", label: "One contract, two readers", caption: "The same change reaches an old reader and a new reader in different ways.",
  content: (
    <Board
      title="What a reader does with a change"
      height={280}
      description="The contract holds the agreed columns, types, meaning, owner and version. An old reader meets new data and a new reader meets old data, and each handles a change differently."
      panels={[
        panel("contract", 20, "Contract", ["the agreed columns,", "types, meaning, owner", "and version"], "store", "then"),
        panel("change", 365, "A change", ["the producer edits a", "field, a type or a", "value"], "web", "then"),
        panel("readers", 710, "Readers", ["Old reader: new data", "New reader: old data", "each handles it its way"], "job"),
      ]}
      wires={[
        { id: "to-change", points: [[290, 157], [365, 157]], label: { text: "then", at: [327, 86] } },
        { id: "to-readers", points: [[635, 157], [710, 157]], label: { text: "then", at: [672, 86] } },
      ]}
    />
  ),
};
