// The whole idea in one picture: the three things a job does with each event.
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

export const watermarkBoard: BoardDeckProps["boards"][number] = {
  id: "watermark", label: "The watermark", caption: "A watermark is a bet that you have waited long enough.",
  content: (
    <Board
      title="From a ride event to a count"
      height={280}
      description="The job reads the event time of each event, moves the watermark to the newest event time minus a fixed bound, and answers a window once the watermark passes its end."
      panels={[
        panel("see", 20, "See an event", ["read when the ride", "ended, on the", "dock's clock"], "api", "then"),
        panel("move", 365, "Move the watermark", ["newest time seen,", "minus a fixed", "bound"], "flink", "then"),
        panel("answer", 710, "Answer the window", ["when the watermark", "passes the end", "of the window"], "store"),
      ]}
      wires={[
        { id: "to-move", points: [[290, 157], [365, 157]], label: { text: "then", at: [327, 86] } },
        { id: "to-answer", points: [[635, 157], [710, 157]], label: { text: "then", at: [672, 86] } },
      ]}
    />
  ),
};
