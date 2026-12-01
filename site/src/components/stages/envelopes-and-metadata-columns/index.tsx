import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { envelopeBoards } from "./boards";
import { Columns, Console, Crashes, Estimate, KeyedOrAppended, NoEventId, PaymentRows, PracticeAnswer, Repeated, SameBytes, SameRow } from "./data";
import { Places } from "./picker";
import { trace } from "./scenes";
import { DeliveryStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_patterns.py", command: "uv run python scripts/capture_patterns.py p13" },
    lede: "Send the story of a record along with it, and leave the record itself as it was.",
    walk: { label: "Six deliveries walkthrough", empty: "Step through six deliveries.", fit: true },
    boards: <BoardDeck label="Context boards" boards={[...envelopeBoards, productionEntry("envelopes-and-metadata-columns", "Payments from the rider app to finance, with the apps, APIs, databases, topics and cache around them.")]} />,
    stage: <DeliveryStage />,
    components: { Columns, Console, Crashes, Estimate, KeyedOrAppended, NoEventId, PaymentRows, Places, PracticeAnswer, Repeated, SameBytes, SameRow },
  };
}
