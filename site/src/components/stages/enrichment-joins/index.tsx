import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { joinBoards } from "./boards";
import { Estimate, Inputs, IntervalSql, NoPrice, PracticeAnswer, Rerun, TemporalSql } from "./data";
import { WhichPrice } from "./picker";
import { trace } from "./scenes";
import { RideStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_patterns.py", command: "uv run python scripts/capture_patterns.py p12" },
    lede: "A ride has no price on it. Choose which price to join on, and when.",
    walk: { label: "One late ride walkthrough", empty: "Step through one ride that is handled late.", fit: true },
    boards: <BoardDeck label="Join boards" boards={[...joinBoards, productionEntry("enrichment-joins", "The joins with the apps, APIs, databases, topics and cache around them.")]} />,
    stage: <RideStage />,
    components: { Estimate, Inputs, IntervalSql, NoPrice, PracticeAnswer, Rerun, TemporalSql, WhichPrice },
  };
}
