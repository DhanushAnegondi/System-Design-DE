import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { splitBoards } from "./boards";
import { Card, PartsRead, ScaleCounts, WhichKey, WhichSplit } from "./data";
import { trace } from "./scenes";
import { PartsStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Split a table by rows, columns or hash for its reads.",
    walk: { label: "Which parts a read opens walkthrough", empty: "Three days of rides are ready.", fit: true },
    boards: <BoardDeck label="Split boards" boards={[...splitBoards, productionEntry("partitioning-and-bucketing", "One app database split by day, a lake table split by day and rider bucket, and the jobs that look after both.")]} />,
    stage: <PartsStage />,
    components: { Card, PartsRead, ScaleCounts, WhichKey, WhichSplit },
  };
}
