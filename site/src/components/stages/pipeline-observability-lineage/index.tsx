import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { runBoard } from "./boards";
import { Choices, Failures, FollowUps, RunRows, Sizes, Sql } from "./data";
import { trace } from "./scenes";
import { RunStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Welcome! At 07:00 finance says yesterday&apos;s revenue is missing. Step through the night and see what the person on call can ask the run rows.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "One failed night from the run row to the closed alert walkthrough", empty: "No run has been recorded yet.", fit: true },
    boards: <BoardDeck label="Run record boards" boards={[runBoard, productionEntry("pipeline-observability-lineage", "Workers write run rows, one alert job reads them and sends to the on-call chat, and an outside alarm watches the alert job.")]} />,
    stage: <RunStage />,
    components: { Choices, Failures, FollowUps, RunRows, Sizes, Sql },
  };
}
