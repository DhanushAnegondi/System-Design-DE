import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { stepsBoard } from "./boards";
import * as data from "./data";
import { trace } from "./scenes";
import { TransformStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_patterns.py", command: "uv run python scripts/capture_patterns.py b4" },
    lede: "Turn messy rows into totals you can trust: check them, clean them, join them, add them up.",
    walk: { label: "Eight rows walkthrough", empty: "These are the eight rows as they arrive. Press next.", fit: true, room: "min-h-72" },
    boards: <BoardDeck label="Transformation boards" boards={[stepsBoard, productionEntry("transformation-layers", "One job runs the four steps and publishes all of its tables together.")]} />,
    stage: <TransformStage />,
    components: { ...data },
  };
}
