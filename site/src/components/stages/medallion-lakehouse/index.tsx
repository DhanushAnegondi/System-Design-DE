import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { layersBoard } from "./boards";
import { Actions, Choices, Failures, FollowUps, Gates, Layers, Sizes } from "./data";
import { trace } from "./scenes";
import { LayersStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Finance asks where one fare in the dashboard came from. Follow one ride day through three layers, then back along its trace to the raw file.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "One ride day through three hops and back walkthrough", empty: "No ride day has been loaded yet.", fit: true },
    boards: <BoardDeck label="Medallion boards" boards={[layersBoard, productionEntry("medallion-lakehouse", "The API writes ride files, the ingest job fills bronze, the silver job fills rides_checked, the gate step runs between silver and gold, and the gold job fills daily_revenue.")]} />,
    stage: <LayersStage />,
    components: { Actions, Choices, Failures, FollowUps, Gates, Layers, Sizes, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
