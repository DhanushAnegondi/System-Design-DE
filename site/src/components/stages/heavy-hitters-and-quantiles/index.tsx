import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { summaryBoards } from "./boards";
import { Boundary, DigestErrors, DuckDB, DuckSQL, ExactOrSketch, FrequencyError, Lists, PythonCode, Sizing, Summaries, Tail } from "./data";
import { trace } from "./scenes";
import { SummaryStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Find the busiest keys and estimate tail latency across a partitioned stream with bounded state.",
    walk: { label: "Hashtag counts and latency walkthrough", empty: "Each row hashes an event into one counter.", fit: true },
    boards: <BoardDeck label="Frequency and latency boards" boards={[
      ...summaryBoards,
      productionEntry("heavy-hitters-and-quantiles", "Workers summarize each window. A reducer combines partition state before serving top keys and latency."),
    ]} />,
    stage: <SummaryStage />,
    components: { Boundary, DigestErrors, DuckDB, DuckSQL, ExactOrSketch, FrequencyError, Lists, PythonCode, Sizing, Summaries, Tail },
  };
}
