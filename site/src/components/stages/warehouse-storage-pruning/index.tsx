import { BoardDeck } from "@/components/boards";
import { CodeCard } from "@/components/page/data-blocks";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { overlapBoards } from "./boards";
import { Breaks, Choices, Reads } from "./data";
import { trace } from "./scenes";
import { BlocksStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        See how Snowflake skips parts of a table, and when a clustering key pays for itself.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "Which micro-partitions a filter reads walkthrough", empty: "Six micro-partitions, loaded by day.", fit: true },
    boards: <BoardDeck label="Pruning boards" boards={[...overlapBoards, productionEntry("warehouse-storage-pruning", "Rides are loaded a day at a time, then read by two APIs.")]} />,
    stage: <BlocksStage />,
    components: { Breaks, Choices, CodeCard, Reads },
  };
}
