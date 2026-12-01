import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { recoveryBoard } from "./boards";
import { Backends, Choices, Failures, FollowUps, Sizes } from "./data";
import { trace } from "./scenes";
import { CheckpointStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Welcome! A machine in our bike-share dies while it is counting rides. Watch the count come back, and see what the readers of the output notice.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "One crash and three sinks walkthrough", empty: "Checkpoint 7 is complete.", fit: true },
    boards: <BoardDeck label="Checkpoint boards" boards={[recoveryBoard, productionEntry("flink-state-checkpoints", "Rides flow from the docks through Kafka to a Flink job that keeps counts, saves checkpoints to an object store and writes a PostgreSQL table that the web app reads.")]} />,
    stage: <CheckpointStage />,
    components: { Backends, Choices, Failures, FollowUps, Sizes },
  };
}
