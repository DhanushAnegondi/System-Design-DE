import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { joinBoards } from "./boards";
import { BroadcastCopies, FourTables, GuestKey, SliceSizes, WhichWay } from "./data";
import { trace } from "./scenes";
import { JoinStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Choose whether to copy a small table, move both tables, or move and sort them, and see what Spark changes while it runs.",
    walk: { label: "Three ways to join walkthrough", empty: "Nine rides and six stations sit on three workers.", fit: true },
    boards: <BoardDeck label="Spark join boards" boards={[...joinBoards, productionEntry("spark-joins-and-aqe", "One day of rides is read from the lake, joined by a Spark job and replaced in an enriched table for reports.")]} />,
    stage: <JoinStage />,
    components: { BroadcastCopies, FourTables, GuestKey, SliceSizes, WhichWay },
  };
}
