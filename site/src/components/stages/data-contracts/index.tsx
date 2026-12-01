import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { contractBoard } from "./boards";
import { Choices, Failures, FollowUps, Sizes, Verdicts } from "./data";
import { trace } from "./scenes";
import { ChangeStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Welcome! Our ride app team wants to change the ride record. Step through five changes and see what an old reader and a new reader get from each.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "Five changes to the ride record", empty: "No change has been chosen yet.", fit: true },
    boards: <BoardDeck label="Contract boards" boards={[contractBoard, productionEntry("data-contracts", "The ride app seals each batch; a check reads it against the contract before the transform publishes a table, and holds what it cannot read.")]} />,
    stage: <ChangeStage />,
    components: { Choices, Failures, FollowUps, Sizes, Verdicts },
  };
}
