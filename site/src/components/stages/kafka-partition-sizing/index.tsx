import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { sizingBoards } from "./boards";
import { CatchUp, KeyChoices } from "./data";
import { trace } from "./scenes";
import { PartitionStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Size partitions for catching up, and spot a hot key.",
    walk: { label: "One hour at peak walkthrough", empty: "Pick a key.", fit: true },
    boards: <BoardDeck label="Keys and partitions boards" boards={[...sizingBoards, productionEntry("kafka-partition-sizing", "The ride API saves each change, one publisher puts it on the topic, and consumers keep the newest state of each ride.")]} />,
    stage: <PartitionStage />,
    components: { CatchUp, KeyChoices, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
