import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { questionsBoard } from "./boards";
import { Choices, Clocks, Failures, FollowUps, Grants, Sizes } from "./data";
import { trace } from "./scenes";
import { ClocksStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        A rider asks to be deleted, and the delete only hides the rows. Follow one request through each layer that kept a copy.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "One deletion request through the clocks walkthrough", empty: "No request has arrived yet.", fit: true },
    boards: <BoardDeck label="Security and governance boards" boards={[questionsBoard, productionEntry("governance-access-retention", "A rider's request reaches the deletion list, the delete job removes the rows, the maintenance job expires snapshots and old versions, and logs of each read go to locked storage.")]} />,
    stage: <ClocksStage />,
    components: { Choices, Clocks, Failures, FollowUps, Grants, Sizes, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
