import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { publishBoard } from "./boards";
import { Choices, Crashes, Failures, FollowUps, Sizes } from "./data";
import { trace } from "./scenes";
import { PublishStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Welcome! Our nightly load stores 297 of 300 rides. Step through one night and see what billing reads with a staging place and without one.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "One night through staging, audit and publish walkthrough", empty: "No batch has been written yet.", fit: true },
    boards: <BoardDeck label="Publish gate boards" boards={[publishBoard, productionEntry("pipeline-tests-write-audit-publish", "A load job writes each attempt to staging, an audit job writes a verdict, and only the publisher writes main.")]} />,
    stage: <PublishStage />,
    components: { Choices, Crashes, Failures, FollowUps, Sizes },
  };
}
