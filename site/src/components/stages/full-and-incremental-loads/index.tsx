import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { loadBoards } from "./boards";
import { Choose, Conflicts, Differences, Estimate, FullRuns, LateRide, Outcomes, Paging, PracticeAnswer, PracticeRows, Reconcile, Replace, UpsertSql } from "./data";
import { trace } from "./scenes";
import { LoadStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_patterns.py", command: "uv run python scripts/capture_patterns.py p01" },
    lede: "Finance wants a copy of the rides table. Learn to copy it all, or only what changed, without quietly losing rides.",
    walk: { label: "Seven load walkthrough", empty: "Step through the seven loads and watch the watermark.", fit: true, room: "min-h-50" },
    boards: <BoardDeck label="Load boards" boards={[...loadBoards, productionEntry("full-and-incremental-loads", "From the rider's app to the finance report, with the two checks beside it.")]} />,
    stage: <LoadStage />,
    components: { Choose, Conflicts, Differences, Estimate, FullRuns, LateRide, Outcomes, Paging, PracticeAnswer, PracticeRows, Reconcile, Replace, UpsertSql },
  };
}
