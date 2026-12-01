import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { fanOutBoards } from "./boards";
import { AirflowLimits, AtOnce, Breaks, CloudLimits, Mapping, PracticeAnswer, Race, Shapes, TenTimes } from "./data";
import { Cases } from "./picker";
import { trace } from "./scenes";
import { FanOutStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_patterns.py", command: "uv run python scripts/capture_patterns.py p19" },
    lede: "Turn one big job into many small ones, and send each one the right way.",
    walk: { label: "200 zone files walkthrough", empty: "The list of 200 zone files is ready and no worker has started.", fit: true },
    boards: <BoardDeck label="Fan-out boards" boards={[...fanOutBoards, productionEntry("fan-out", "Zone files, the list, the workers, the join and the operations screen, with the checks around them.")]} />,
    stage: <FanOutStage />,
    components: { AirflowLimits, AtOnce, Breaks, Cases, CloudLimits, Mapping, PracticeAnswer, Race, Shapes, TenTimes },
  };
}
