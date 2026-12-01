import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { fanInBoards } from "./boards";
import { Arrivals, Breaks, EngineTraps, Engines, Estimate, PracticeAnswer, PracticeInputs, Race, Rules } from "./data";
import { PublishCases } from "./picker";
import { trace } from "./scenes";
import { FanInStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_patterns.py", command: "uv run python scripts/capture_patterns.py p18" },
    lede: "Several inputs meet in one step. Decide how long to wait, and what to show when one is late.",
    walk: { label: "Four zones into one report walkthrough", empty: "No zone has arrived yet and the report is due at 07:00.", fit: true },
    boards: <BoardDeck label="Fan-in boards" boards={[...fanInBoards, productionEntry("fan-in", "Zone files, loads, the arrival log, the join and the operations screen, with the cache and alerts around them.")]} />,
    stage: <FanInStage />,
    components: { Arrivals, Breaks, EngineTraps, Engines, Estimate, PracticeAnswer, PracticeInputs, PublishCases, Race, Rules },
  };
}
