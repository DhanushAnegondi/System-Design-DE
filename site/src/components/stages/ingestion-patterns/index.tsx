import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { storyBoard } from "./boards";
import { ApiTime, ChooseDatabase, ChooseHanded, Failures, FileSizes, FollowUps, LogHeld, TenOClock } from "./data";
import { trace } from "./scenes";
import { RideStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Five sources feed one warehouse. Learn which way of collecting suits each, and what each can miss.",
    walk: { label: "One ride walkthrough", empty: "Step through six ways of collecting the same ride.", fit: true, room: "min-h-92" },
    boards: <BoardDeck label="Ingestion boards" boards={[storyBoard, productionEntry("ingestion-patterns", "Each source keeps its own reader, and the warehouse's raw tables receive them all.")]} />,
    stage: <RideStage />,
    components: { ApiTime, ChooseDatabase, ChooseHanded, Failures, FileSizes, FollowUps, LogHeld, TenOClock },
  };
}
