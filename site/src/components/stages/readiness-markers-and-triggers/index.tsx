import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { markerBoards } from "./boards";
import { Checks, Deadline, EmptyNight, Estimate, HalfNight, MarkerFile, PracticeAnswer, PracticeRows, Stopped, Triggers } from "./data";
import { trace } from "./scenes";
import { WriterStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_patterns.py", command: "uv run python scripts/capture_patterns.py p03" },
    lede: "A partner sends the night's rides as three files. Learn how a billing job can tell that all of them have arrived.",
    walk: { label: "Six step writer walkthrough", empty: "Step through the writer and compare three ways to start.", fit: true },
    boards: <BoardDeck label="Start boards" boards={[...markerBoards, productionEntry("readiness-markers-and-triggers", "From the partner's export to the billing report, with a deadline check beside it.")]} />,
    stage: <WriterStage />,
    components: { Checks, Deadline, EmptyNight, Estimate, HalfNight, MarkerFile, PracticeAnswer, PracticeRows, Stopped, Triggers },
  };
}
