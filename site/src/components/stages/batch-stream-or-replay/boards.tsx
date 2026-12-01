// The whole idea in one picture: the log must still hold the days, v2 reads them again beside v1, and the view moves
// only after a per-day comparison (content/claims/f1.md, the idea and the publish protocol).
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

export const replayBoard: BoardDeckProps["boards"][number] = {
  id: "replay", label: "Replay beside the live job", caption: "A replay rebuilds only what the log still holds.",
  content: (
    <Board
      title="Keep, replay, compare"
      height={280}
      description="The log must still hold the first affected day. Job v2 reads it again from recorded offsets and writes only its own table. The serving view moves to it after every closed day is compared."
      panels={[
        panel("log", 20, "Log", ["the topic keeps 35 days", "and must still hold the", "first affected day"], "kafka", "replay"),
        panel("replay", 365, "Replay", ["job v2 reads from the", "recorded offsets and", "writes only revenue_v2"], "job", "compare"),
        panel("switch", 710, "Switch", ["every closed day is", "compared, then the view", "points at revenue_v2"], "database"),
      ]}
      wires={[
        { id: "to-replay", points: [[290, 166], [365, 166]], label: { text: "replay", at: [327, 148] } },
        { id: "to-switch", points: [[635, 166], [710, 166]], label: { text: "compare", at: [672, 148] } },
      ]}
    />
  ),
};
