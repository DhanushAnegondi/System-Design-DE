import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { splitBoard } from "./boards";
import { Breaks, Engines, EngineSettings, FollowUps, Sizes } from "./data";
import { trace } from "./scenes";
import { QueueStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        A dashboard hangs while one long scan runs on the same warehouse. Watch the queue grow, then see the same scan on its own compute.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "One pool against two, walkthrough", empty: "The scan has not started.", fit: true },
    boards: <BoardDeck label="Query engine boards" boards={[splitBoard, productionEntry("query-engines-over-the-lake", "Spark writes the table, the warehouse and the Athena workgroup read it for their own users, and each sends queued and refused queries to alerting.")]} />,
    stage: <QueueStage />,
    components: { Breaks, Engines, EngineSettings, FollowUps, Sizes, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
