import { BoardDeck } from "@/components/boards";
import { CodeCard } from "@/components/page/data-blocks";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { runnerBoards } from "./boards";
import { AfterFix, Backfill, DayLoad, Hourly, KeyRuns, PracticeAnswer } from "./data";
import { trace } from "./scenes";
import { RunnersStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Choose how many runs may be active at once by looking at what they share.",
    walk: { label: "A 90-day backfill walkthrough", empty: "Ninety ride days are waiting to be reloaded.", fit: true },
    boards: <BoardDeck label="Concurrency boards" boards={[...runnerBoards, productionEntry("concurrency-limits", "The day load and the balance job, from station files to the operations web app, with the checks that watch them.")]} />,
    stage: <RunnersStage />,
    components: { AfterFix, Backfill, CodeCard, DayLoad, Hourly, KeyRuns, PracticeAnswer },
  };
}
