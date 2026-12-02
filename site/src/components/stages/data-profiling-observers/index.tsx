import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { profileBoards } from "./boards";
import { AlertAnswers, Card, Day8, HardRules, ScaleCost, SoftRules, WhichOne } from "./data";
import { trace } from "./scenes";
import { ProfileStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Every fare can look valid while reported revenue is 100 times too high.",
    walk: { label: "Five batches for one day walkthrough", empty: "Seven days are published, and day 8 has not arrived.", fit: true },
    boards: <BoardDeck label="Profiling boards" boards={[...profileBoards, productionEntry("data-profiling-observers", "Rides move to staging, a publish job gates them, and other jobs watch what is published and what is missing.")]} />,
    stage: <ProfileStage />,
    components: { AlertAnswers, Card, Day8, HardRules, ScaleCost, SoftRules, WhichOne, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
