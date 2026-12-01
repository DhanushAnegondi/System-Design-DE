import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { layersBoard } from "./boards";
import { Choices, Failures, FollowUps, GuardCases, Layers, Sizes } from "./data";
import { trace } from "./scenes";
import { LayersStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Storage, catalog, compute and orchestration each own one job. Follow one ride day and watch which of them changes the table.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "One ride day, layer by layer, walkthrough", empty: "Nothing has run for this ride day yet.", fit: true },
    boards: <BoardDeck label="Platform layers boards" boards={[layersBoard, productionEntry("data-platform-layers", "The ride service lands files and a list, Airflow starts the Spark job, the job commits through the catalog, and queries serve the dashboards and the freshness check.")]} />,
    stage: <LayersStage />,
    components: { Choices, Failures, FollowUps, GuardCases, Layers, Sizes, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
