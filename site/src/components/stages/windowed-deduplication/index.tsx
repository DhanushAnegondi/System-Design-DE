import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { dedupBoards } from "./boards";
import { Crash, Estimate, PracticeAnswer, PracticeRows, Replay, Restart, Windows } from "./data";
import { trace } from "./scenes";
import { DedupStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_patterns.py", command: "uv run python scripts/capture_patterns.py p05" },
    lede: "A sensor loses a reply and sends the same reading again. Drop the copy, and know which copies still get through.",
    walk: { label: "Eight record walkthrough", empty: "Pick a window, then read the eight records one by one.", fit: true },
    boards: <BoardDeck label="Deduplication boards" boards={[...dedupBoards, productionEntry("windowed-deduplication", "The remembered IDs live in a database that every consumer can reach.")]} />,
    stage: <DedupStage />,
    components: { Crash, Estimate, PracticeAnswer, PracticeRows, Replay, Restart, Windows },
  };
}
