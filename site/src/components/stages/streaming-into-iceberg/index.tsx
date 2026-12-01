import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { commitBoard } from "./boards";
import { Choices, Failures, FollowUps, Sizes } from "./data";
import { trace } from "./scenes";
import { CommitStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Welcome! Our docks send finished rides, and a job writes them into a table that analysts query. Watch when a reader can first see them.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "Three commits and a crash walkthrough", empty: "No rides have arrived yet.", fit: true },
    boards: <BoardDeck label="Commit boards" boards={[commitBoard, productionEntry("streaming-into-iceberg", "Rides flow from the docks through Kafka to a Flink job that writes data files and commits them to an Iceberg table, which a maintenance job tidies and a query engine reads.")]} />,
    stage: <CommitStage />,
    components: { Choices, Failures, FollowUps, Sizes },
  };
}
