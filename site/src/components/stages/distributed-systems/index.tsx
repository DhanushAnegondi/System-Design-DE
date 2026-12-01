import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { splitBoards } from "./boards";
import { Acks, Basket, Breaks, Taps } from "./data";
import { trace } from "./scenes";
import { PartitionStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Decide where a record lives, when a write is safe, who may write and what a timeout means.
        <span className="mt-1 block">Try it: choose Interactive and press Next twice to see which setting loses a record.</span>
      </>
    ),
    walk: { label: "Distributed systems walkthrough", empty: "One partition has three copies, all in sync.", fit: true },
    boards: <BoardDeck label="Distributed systems boards" boards={[...splitBoards, productionEntry("distributed-systems", "A food delivery app: orders, baskets and screen taps, each in a different system.")]} />,
    stage: <PartitionStage />,
    // A numbered list shows no numbers under the article's own styles.
    components: { Acks, Taps, Basket, Breaks, ol: (props) => <ol className="mt-4 list-decimal pl-6" {...props} /> },
  };
}
