import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { checkBoard } from "./boards";
import { BlockOrWarn, DbtTests, Failures, FollowUps, Missing, Sizes, Sql, Tables, Validity } from "./data";
import { trace } from "./scenes";
import { CheckStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Welcome! Our ride app sends one day of rides to the warehouse, and the count looks right. Watch five checks find what it hides.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "Five checks on one night's batch walkthrough", empty: "No batch has been checked yet.", fit: true },
    boards: <BoardDeck label="Quality check boards" boards={[checkBoard, productionEntry("quality-dimension-checks", "A loader writes each batch and its load record, a checker writes five verdicts, and an alert and a dashboard read them.")]} />,
    stage: <CheckStage />,
    components: { BlockOrWarn, DbtTests, Failures, FollowUps, Missing, Sizes, Sql, Tables, Validity },
  };
}
