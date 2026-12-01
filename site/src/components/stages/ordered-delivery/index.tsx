import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { orderBoards } from "./boards";
import { Batches, Checked, Estimate, Hole, NaiveArrival, NewTopic, NextOnly, Partitions, PracticeRows, ReceiverStatement, Requests, Resend, RetrySwap } from "./data";
import { trace } from "./scenes";
import { OrderStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_patterns.py", command: "uv run python scripts/capture_patterns.py p16" },
    lede: "A bike is unlocked, locked, then sent to repair. If those arrive in another order, the map shows a broken bike as available.",
    walk: { label: "Sending walkthrough", empty: "Six events wait in the sender's list.", fit: true },
    boards: <BoardDeck label="Ordering boards" boards={[...orderBoards, productionEntry("ordered-delivery", "The sequence number is taken where the event is created, and checked where it is applied.")]} />,
    stage: <OrderStage />,
    components: { Batches, Checked, Estimate, Hole, NaiveArrival, NewTopic, NextOnly, Partitions, PracticeRows, ReceiverStatement, Requests, Resend, RetrySwap },
  };
}
