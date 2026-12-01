import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { swapBoards } from "./boards";
import { Columns, Estimate, Late, Missing, Permissions, PracticeAnswer, Retention, SwapSql, Waiting } from "./data";
import { Versions } from "./picker";
import { trace } from "./scenes";
import { SwapStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_patterns.py", command: "uv run python scripts/capture_patterns.py p11" },
    lede: "Switch riders to a new price list without rewriting the one they are reading.",
    walk: { label: "One price change walkthrough", empty: "Riders read prices through one view, and it reads the first list.", fit: true },
    boards: <BoardDeck label="Swap boards" boards={[...swapBoards, productionEntry("versioned-view-swap", "The same swap with the apps, API, databases and cache around it.")]} />,
    stage: <SwapStage />,
    components: { Columns, Estimate, Late, Missing, Permissions, PracticeAnswer, Retention, SwapSql, Versions, Waiting },
  };
}
