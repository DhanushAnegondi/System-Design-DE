import { BoardDeck } from "@/components/boards";
import { Estimate } from "@/components/page/estimate";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { boards } from "./boards";
import { Averages, FanOut, LoadSql, Missing, Reload, Repairs, RestAverages, Turnaways, Walk } from "./data";
import { moments, trace } from "./scenes";
import { GrainStage } from "./stage";

const slug = "grain-and-fact-types";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_grain.py", command: "uv run python scripts/capture_grain.py" },
    lede: "How many bikes were at a station each midnight, and how long do repairs take? A ride row answers neither.",
    walk: { label: "Rows as events happen", empty: "Four empty fact tables.", fit: true },
    boards: <BoardDeck label="Grain boards" boards={[...boards, productionEntry(slug, "Events land first; scheduled jobs build the snapshots from them.")]} />,
    stage: <GrainStage moments={moments} />,
    components: { Averages, FanOut, LoadSql, Missing, Reload, Repairs, RestAverages, Turnaways, Walk, Size: () => <Estimate topic={slug} /> },
  };
}
