import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { keyBoards } from "./boards";
import { Keyed, PlainInsert, Reused, Schema, Waiting } from "./data";
import { trace } from "./scenes";
import { KeysStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_patterns.py", command: "uv run python scripts/capture_patterns.py" },
    lede: "A job that retries a write cannot tell whether the first try worked, so the table has to.",
    walk: { label: "Idempotency keys walkthrough", empty: "One award is already in the ledger.", fit: true },
    boards: <BoardDeck label="Idempotency keys boards" boards={[...keyBoards, productionEntry("idempotency-keys", "Two stacks, unequal guarantees: Postgres enforces the key; the Iceberg merge needs a single writer.")]} />,
    stage: <KeysStage />,
    components: { Schema, Keyed, PlainInsert, Reused, Waiting },
  };
}
