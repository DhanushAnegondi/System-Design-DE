import { BoardDeck } from "@/components/boards";
import { Estimate } from "@/components/page/estimate";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { boards } from "./boards";
import { Loader, Queries, Refused, Repeated, Spellings } from "./data";
import { trace } from "./scenes";
import { LayoutStage } from "./stage";

const slug = "physical-layout-for-models";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_m7.py", command: "uv run python scripts/capture_m7.py" },
    lede: "Support, operations and finance read the same ride table with different filters. See how to turn that list of queries into partitions and indexes.",
    walk: { label: "Running six queries", empty: "No query has run yet.", fit: true },
    boards: <BoardDeck label="Physical layout boards" boards={[...boards, productionEntry(slug, "The layout serves the reads; jobs keep its partitions in step.")]} />,
    stage: <LayoutStage />,
    components: { Loader, Queries, Refused, Repeated, Spellings, Size: () => <Estimate topic={slug} /> },
  };
}
