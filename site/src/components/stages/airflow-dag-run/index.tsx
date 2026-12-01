import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { dayBoard } from "./boards";
import { Catchup, Failures, FollowUps, RetryTime, TaskStates } from "./data";
import { trace } from "./scenes";
import { RunStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        See which day a nightly job is for, when it starts, and what happens when a step fails or a day is missed.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "One run, two timetables walkthrough", empty: "One report, for the rides of 8 March.", fit: true },
    boards: <BoardDeck label="Dag run boards" boards={[dayBoard, productionEntry("airflow-dag-run", "Airflow starts each step, the steps write the warehouse, and finance reads the totals with their day.")]} />,
    stage: <RunStage />,
    components: { Catchup, Failures, FollowUps, RetryTime, TaskStates },
  };
}
