import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { overwriteBoards } from "./boards";
import { AppendTwice, Calls, Delta, Estimate, Failures, FilterTwice, Guard, Loader, Mixed, PracticeAnswer, PracticeRows, Swap } from "./data";
import { ScopePicker } from "./picker";
import { trace } from "./scenes";
import { OverwriteStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_patterns.py", command: "uv run python scripts/capture_patterns.py p07" },
    lede: "Rerun a load by replacing exactly what it wrote, so the same input run again leaves the same rows.",
    walk: { label: "Overwrite walkthrough", empty: "Six summary rows are in the table.", fit: true },
    boards: <BoardDeck label="Overwrite boards" boards={[...overwriteBoards, productionEntry("overwrite-partition-or-table", "One job owns the day it replaces; the catalog commit is what readers notice.")]} />,
    stage: <OverwriteStage />,
    components: { AppendTwice, Calls, Delta, Estimate, Failures, FilterTwice, Guard, Loader, Mixed, PracticeAnswer, PracticeRows, ScopePicker, Swap },
  };
}
