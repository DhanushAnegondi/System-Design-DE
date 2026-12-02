// The whole idea in one picture: dbt builds and tests in a clone, and one swap makes the build schema the live one
// (content/claims/f5.md, the idea and the publish protocol).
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

export const swapBoard: BoardDeckProps["boards"][number] = {
  id: "swap", label: "Build off to the side, then swap", caption: "Readers see the old batch or the new one.",
  content: (
    <Board
      title="Raw tables, build schema, live schema"
      height={280}
      description="The load fills the raw tables. dbt builds and tests in the build schema, a clone of the live schema, with batch_info last. One swap of the two schemas makes the batch live, and readers only read the live schema."
      panels={[
        panel("raw", 20, "Raw tables", ["the manifest's files, loaded", "by COPY with FILES, plus one", "row in batch_log"], "snowflake", "dbt build"),
        panel("build", 365, "Build schema", ["a clone of the live schema,", "built and tested here,", "batch_info built last"], "dbt", "swap"),
        panel("live", 710, "Live schema", ["the swap makes the batch", "live in one step; readers", "see one batch at a time"], "snowflake"),
      ]}
      wires={[
        { id: "to-build", points: [[290, 166], [365, 166]], label: { text: "dbt build", at: [327, 148] } },
        { id: "to-live", points: [[635, 166], [710, 166]], label: { text: "swap", at: [672, 148] } },
      ]}
    />
  ),
};
