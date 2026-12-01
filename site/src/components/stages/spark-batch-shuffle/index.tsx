import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { jobBoard } from "./boards";
import { Failures, FinePrint, FollowUps, ReadTime, Sizes } from "./data";
import { trace } from "./scenes";
import { SparkStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        See how one nightly job splits into stages and tasks, why rows move between machines, and why one task can run on alone.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "One job, stage by stage walkthrough", empty: "One nightly report over 40 GB of ride files.", fit: true },
    boards: <BoardDeck label="Spark job boards" boards={[jobBoard, productionEntry("spark-batch-shuffle", "A scheduler starts the extract, waits for the mark that the day's files are complete, then starts one Spark job that replaces that day's report.")]} />,
    stage: <SparkStage />,
    components: { Failures, FinePrint, FollowUps, ReadTime, Sizes },
  };
}
