import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { signalBoard } from "./boards";
import { Choices, Failures, FollowUps, Sizes } from "./data";
import { trace } from "./scenes";
import { MergeStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Welcome! Finance waits on two of our datasets, and ingestion has just published three days of one. Watch how many runs start.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "Three published days and one finance run walkthrough", empty: "Nothing has been published yet.", fit: true },
    boards: <BoardDeck label="Orchestration boards" boards={[signalBoard, productionEntry("orchestration-at-platform-scale", "Three teams share Airflow and Spark. Each writes its own tables and ready rows, and an outside check pages the owner of a day that is not ready.")]} />,
    stage: <MergeStage />,
    components: { Choices, Failures, FollowUps, Sizes, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
