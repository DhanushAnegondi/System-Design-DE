import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { aggregationBoards } from "./boards";
import { Averages, Estimate, Inputs, PracticeAnswer, PracticeRides, Riders, Split } from "./data";
import { Ways } from "./picker";
import { trace } from "./scenes";
import { ShuffleStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_patterns.py", command: "uv run python scripts/capture_patterns.py p14" },
    lede: "Find out when a count per station has to move rows between machines, and how to keep that move small.",
    walk: { label: "Counting on three workers walkthrough", empty: "Fifteen rides sit on three workers.", fit: true },
    boards: <BoardDeck label="Aggregation boards" boards={[...aggregationBoards, productionEntry("local-and-distributed-aggregation", "The nightly and live counts with the apps, APIs, databases, topic and cache around them.")]} />,
    stage: <ShuffleStage />,
    components: { Averages, Estimate, Inputs, PracticeAnswer, PracticeRides, Riders, Split, Ways },
  };
}
