// The map of the page in one picture: three steps, each with its own promise.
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

export const stepsBoard: BoardDeckProps["boards"][number] = {
  id: "steps", label: "Three steps", caption: "A guarantee belongs to one step. Name the step, then check the next one.",
  content: (
    <Board
      title="Three steps, three promises"
      height={280}
      description="The producer sends a fare to a Kafka broker, and a ledger writer reads it into a database. Each step has its own way to lose a fare or to repeat it."
      panels={[
        panel("producer", 20, "Producer", ["did the broker store it?", "a lost reply leaves", "that unknown"], "api", "send"),
        panel("broker", 365, "Broker", ["do the copies keep it?", "for as long as the", "reader needs it"], "kafka", "read"),
        panel("sink", 710, "Writer and ledger", ["is the charge there", "once? the database", "key decides"], "postgres"),
      ]}
      wires={[
        { id: "send", points: [[290, 157], [365, 157]], label: { text: "send", at: [327, 86] } },
        { id: "read", points: [[635, 157], [710, 157]], label: { text: "read", at: [672, 86] } },
      ]}
    />
  ),
};
