import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { stateBoard } from "./boards";
import { Costs, CursorStory, Estimate, PracticeAnswer, Recovery } from "./data";
import { Policies } from "./picker";
import { trace } from "./scenes";
import { BreakerStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_patterns.py", command: "uv run python scripts/capture_patterns.py p04" },
    lede: "A payment partner stops answering. Learn how to stop hammering it, and how to start again safely.",
    walk: { label: "One outage walkthrough", empty: "Step through one outage and watch the breaker.", fit: true, room: "min-h-42" },
    boards: <BoardDeck label="Breaker boards" boards={[stateBoard, productionEntry("circuit-breaker", "The same breaker with the apps, API, database and cache around it.")]} />,
    stage: <BreakerStage />,
    components: { Costs, CursorStory, Estimate, Policies, PracticeAnswer, Recovery },
  };
}
