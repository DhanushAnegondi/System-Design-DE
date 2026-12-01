import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { seamBoard } from "./boards";
import { Choices, Failures, FollowUps, Sizes, Stores } from "./data";
import { trace } from "./scenes";
import { SeamStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Welcome! A station count read from two places can show 41 now and 43 a few minutes later. Watch one minute cross the seam from the serving store to the lake.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "One minute crossing the seam", empty: "No minute has been read yet.", fit: true },
    boards: <BoardDeck label="Seam boards" boards={[seamBoard, productionEntry("realtime-analytics-serving", "A rider app emits events. A stream job fills the serving table, a Spark job fills the lake table, and the dashboard API reads the lake first, then the serving table.")]} />,
    stage: <SeamStage />,
    components: { Choices, Failures, FollowUps, Sizes, Stores, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
