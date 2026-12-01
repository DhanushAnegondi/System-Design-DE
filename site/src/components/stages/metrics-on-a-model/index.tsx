import { BoardDeck } from "@/components/boards";
import { Estimate } from "@/components/page/estimate";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { boards } from "./boards";
import { Definitions, PracticeRows, ThreeNumbers } from "./data";
import { AcrossTime, ByPlan } from "./pickers";
import { trace } from "./scenes";
import { MetricsStage } from "./stage";

const slug = "metrics-on-a-model";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/build_metrics.py", command: "uv run python scripts/build_metrics.py" },
    lede: "Three people ask for monthly recurring revenue and bring three numbers. Write the metric down once, with the row it counts and the rule for time.",
    walk: { label: "Three month end walkthrough", empty: "No month end has been added yet.", fit: true },
    boards: <BoardDeck label="Metric boards" boards={[...boards, productionEntry(slug, "Definitions are deployed like code, and every reader asks the same service.")]} />,
    stage: <MetricsStage />,
    components: { AcrossTime, ByPlan, Definitions, PracticeRows, ThreeNumbers, Size: () => <Estimate topic={slug} /> },
  };
}
