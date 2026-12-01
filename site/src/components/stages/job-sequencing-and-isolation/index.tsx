import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { sequenceBoards } from "./boards";
import { Failures, FixRerun, Mails, PracticeAnswer, PracticeSteps, Published, Refused, Sizes, Steps } from "./data";
import { trace } from "./scenes";
import { SequenceStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_patterns.py", command: "uv run python scripts/capture_patterns.py p17" },
    lede: "Put dependent work in order, so that one failure only makes you redo a small part.",
    walk: { label: "One failure in a nightly run walkthrough", empty: "Five steps are ready for ride day 2026-11-26.", fit: true },
    boards: <BoardDeck label="Job sequencing boards" boards={[...sequenceBoards, productionEntry("job-sequencing-and-isolation", "The nightly run from the app database to the finance email and web app, with its stores, APIs, cache and alerts.")]} />,
    stage: <SequenceStage />,
    components: { Failures, FixRerun, Mails, PracticeAnswer, PracticeSteps, Published, Refused, Sizes, Steps },
  };
}
