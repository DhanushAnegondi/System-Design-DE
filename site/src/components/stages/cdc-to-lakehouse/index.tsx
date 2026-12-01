import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { applyBoard } from "./boards";
import { Choices, Failures, FollowUps, Guard, Sizes } from "./data";
import { trace } from "./scenes";
import { RideStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Welcome! A deleted ride stays in the report, and a dashboard runs minutes behind. Watch one ride move through the log, the stream and the task.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "One ride through the loader, the stream and the task", empty: "No change has landed yet.", fit: true },
    boards: <BoardDeck label="Change boards" boards={[applyBoard, productionEntry("cdc-to-lakehouse", "An app and its API write the source database. A loader appends its changes, one task applies them by position, and three readers take the tables.")]} />,
    stage: <RideStage />,
    components: { Guard, Choices, Failures, FollowUps, Sizes, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
