import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { questionsBoard } from "./boards";
import { Choices, Failures, FollowUps, Questions, Sizes, Together } from "./data";
import { trace } from "./scenes";
import { MonitorStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Welcome! Our live station map is 20 minutes behind, yet the job is running. Read four numbers, one question each, and find the cause.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "Four readings of a late map walkthrough", empty: "Nothing has been read yet.", fit: true },
    boards: <BoardDeck label="Monitoring boards" boards={[questionsBoard, productionEntry("streaming-monitoring", "Rides flow from the app through Kafka to a Flink job that writes counts and checkpoints, while a lag exporter and the job report to a metric store whose alarms page a person.")]} />,
    stage: <MonitorStage />,
    components: { Choices, Failures, FollowUps, Questions, Sizes, Together },
  };
}
