import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { stepsBoard } from "./boards";
import { Failures, FollowUps, Sizes, WhereFrom } from "./data";
import { trace } from "./scenes";
import { DeliveryStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Welcome! Follow one bike-share fare through Kafka and learn what each step promises, and where a second copy can slip in.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "One fare, delivered three times walkthrough", empty: "One fare of 350 cents, not sent yet.", fit: true },
    boards: <BoardDeck label="Delivery guarantee boards" boards={[stepsBoard, productionEntry("kafka-delivery-guarantees", "The fare service saves the fare before sending it, the ledger writer stores one charge per fare id, and a monitor looks for fares that never arrived.")]} />,
    stage: <DeliveryStage />,
    components: { Failures, FollowUps, Sizes, WhereFrom },
  };
}
