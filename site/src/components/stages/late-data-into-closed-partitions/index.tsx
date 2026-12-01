import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { boards } from "./boards";
import { Batches, Crash, Estimate, FirstShown, OnlyThoseDays, PracticeAnswer, PracticeNext, PracticeRevisions, Resends } from "./data";
import { RulePicker } from "./rules";
import { trace } from "./scenes";
import { LateStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_patterns.py", command: "uv run python scripts/capture_patterns.py p06" },
    lede: "A fridge sensor sends yesterday's reading today. Fold it into the day you already published, or say clearly that you will not.",
    walk: { label: "Late batch walkthrough", empty: "Two days are published from four readings.", fit: true },
    boards: <BoardDeck label="Late data boards" boards={[...boards, productionEntry("late-data-into-closed-partitions", "Every table has one job that writes it. The jobs that react to a restated day are on the After a restatement board.")]} />,
    stage: <LateStage />,
    components: { Batches, Crash, Estimate, FirstShown, OnlyThoseDays, PracticeAnswer, PracticeNext, PracticeRevisions, Resends, RulePicker },
  };
}
