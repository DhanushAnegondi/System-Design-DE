import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { watermarkBoard } from "./boards";
import { Choices, Failures, FollowUps, Sizes, SparkBatches } from "./data";
import { trace } from "./scenes";
import { WatermarkStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Welcome! Some bike-share rides report late. Follow eight of them and see which ones still make it into the count.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "Eight rides and one watermark walkthrough", empty: "No ride events have arrived yet.", fit: true },
    boards: <BoardDeck label="Watermark boards" boards={[watermarkBoard, productionEntry("event-time-watermarks", "Ride events travel from the docks through Kafka to a Flink job that writes live counts, while a nightly job rebuilds final counts from the raw events.")]} />,
    stage: <WatermarkStage />,
    components: { Choices, Failures, FollowUps, Sizes, SparkBatches },
  };
}
