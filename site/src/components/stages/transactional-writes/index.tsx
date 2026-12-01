import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { billBoards } from "./boards";
import { Estimate, KeyedStep, PracticeAnswer, ReadPosition, SecondRun, TwoReads, WhatKafkaRuns } from "./data";
import { Consumers, Writes } from "./picker";
import { trace } from "./scenes";
import { BillStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_patterns.py", command: "uv run python scripts/capture_patterns.py p10" },
    lede: "A night job writes a bill in several rows. Make readers get all of it or none of it.",
    walk: { label: "Night bill walkthrough", empty: "Step through one night's bill.", fit: true },
    boards: <BoardDeck label="Night bill boards" boards={[...billBoards, productionEntry("transactional-writes", "The night bill and the live receipts, with the apps, APIs, databases, topics and cache around them.")]} />,
    stage: <BillStage />,
    components: { Consumers, Estimate, KeyedStep, PracticeAnswer, ReadPosition, SecondRun, TwoReads, WhatKafkaRuns, Writes },
  };
}
