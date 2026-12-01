import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { batchBoard } from "./boards";
import { Failures, FollowUps, SinkChoices, Sizes } from "./data";
import { trace } from "./scenes";
import { SparkStreamStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Welcome! Follow six bike-share ride events through a streaming job, crash it, and see why nothing is stored twice.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "Two micro-batches and one crash walkthrough", empty: "Six ride events wait in the topic.", fit: true },
    boards: <BoardDeck label="Structured Streaming boards" boards={[batchBoard, productionEntry("spark-structured-streaming", "Ride events travel from the rider app through Kafka to a streaming query that writes them to PostgreSQL, while a monitor watches how far behind it is.")]} />,
    stage: <SparkStreamStage />,
    components: { Failures, FollowUps, SinkChoices, Sizes },
  };
}
