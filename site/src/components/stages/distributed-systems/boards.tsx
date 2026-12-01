// One idea as a left-to-right flow: split by key, copy each slice, hand the lead on when a server fails.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";

const width = 288;
const height = 142;

function panel(x: number, label: string, rows: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  const content = (
    <HeaderBox width={width} height={height} title={[label]}>
      {rows.map((row, i) => <text key={row} x={12} y={80 + i * 22}>{row}</text>)}
    </HeaderBox>
  );
  return { id: label, label, x, y: 64, width, height, content, nextLabel };
}

export const splitBoards: [BoardDeckProps["boards"][number]] = [
  {
    id: "split", label: "Split and copy", caption: "How Apache Kafka does it: the same key goes to the same slice, each slice has copies, and one copy leads.",
    content: (
      <Board
        title="One Kafka topic: split, then copy"
        height={232}
        description="A topic is split into partitions by key. Each partition has copies on several brokers, one leader and followers. If a broker fails, the controller elects an in-sync follower as leader."
        panels={[
          panel(20, "Split by key", ["the key picks the", "partition: customer", "c-7 stays together"], "Copy"),
          panel(356, "Copy each slice", ["3 brokers hold it:", "1 leader takes writes,", "2 followers copy"], "Fail over"),
          panel(692, "A broker fails", ["the controller makes", "an in-sync copy", "the new leader"]),
        ]}
        wires={[
          { id: "copy", points: [[308, 150], [356, 150]] },
          { id: "over", points: [[644, 150], [692, 150]] },
        ]}
      />
    ),
  },
];
