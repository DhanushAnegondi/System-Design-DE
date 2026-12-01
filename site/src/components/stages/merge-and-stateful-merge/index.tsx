import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { mergeBoards } from "./boards";
import { Crashes, Dedupe, Deletes, Estimate, PracticeAnswer, PracticeRows, Recovery, Resend, Statement } from "./data";
import { trace } from "./scenes";
import { MergeStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_patterns.py", command: "uv run python scripts/capture_patterns.py p08" },
    lede: "Apply changes by their version, and keep enough of the past to take a bad run back.",
    walk: { label: "Merge and undo walkthrough", empty: "These are the two stock rows a bad run will hit.", fit: true },
    boards: <BoardDeck label="Merge boards" boards={[...mergeBoards, productionEntry("merge-and-stateful-merge", "Undo restores rows in PostgreSQL and a whole table state in a table format.")]} />,
    stage: <MergeStage />,
    components: { Crashes, Dedupe, Deletes, Estimate, PracticeAnswer, PracticeRows, Recovery, Resend, Statement },
  };
}
