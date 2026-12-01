import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { ProductionBoard } from "@/components/preview/production-board";
import { productionEntry } from "@/components/preview/production-entry";
import { reportingBoard } from "@/content/arch/full-and-incremental-loads";
import { loadBoards } from "./boards";
import { Choose, Conflicts, Differences, Estimate, FullRuns, LateRide, Outcomes, Paging, PracticeAnswer, PracticeRows, Reconcile, Replace, UpsertSql } from "./data";
import { trace } from "./scenes";
import { LoadStage } from "./stage";

// The Reporting API and its cache are drawn here, not on the production board, where their wire crosses the replication wire.
const reportingEntry = {
  id: "reporting",
  label: "Reporting",
  caption: "The finance report reads the warehouse through an API with a short cache.",
  content: <ProductionBoard topic={reportingBoard} />,
};

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_patterns.py", command: "uv run python scripts/capture_patterns.py p01" },
    lede: "Finance wants a copy of the rides table. Learn to copy it all, or only what changed, without quietly losing rides.",
    walk: { label: "Seven load walkthrough", empty: "Step through the seven loads and watch the watermark.", fit: true, room: "min-h-50" },
    boards: <BoardDeck label="Load boards" boards={[...loadBoards, reportingEntry, productionEntry("full-and-incremental-loads", "From the rider's app to the finance report, with the two checks beside it.")]} />,
    stage: <LoadStage />,
    components: { Choose, Conflicts, Differences, Estimate, FullRuns, LateRide, Outcomes, Paging, PracticeAnswer, PracticeRows, Reconcile, Replace, UpsertSql },
  };
}
