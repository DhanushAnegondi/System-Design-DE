import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { recoveryBoard } from "./boards";
import { Alerts, Failures, FollowUps, FourWays, Objective, Objectives, Sizes, Sum } from "./data";
import { trace } from "./scenes";
import { BudgetStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Welcome! Our revenue table is rebuilt every hour, and a stalled loader spends its allowed bad time. Watch the two alerts fire.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "A stalled loader against the freshness budget walkthrough", empty: "The loader has not stopped yet.", fit: true },
    boards: <BoardDeck label="Reliability and recovery boards" boards={[recoveryBoard, productionEntry("reliability-and-recovery", "The ride app writes its database and a topic, a loader fills the raw copy and the live revenue table, a replay job restores beside it, and a monitor reads the live table to page on-call.")]} />,
    stage: <BudgetStage />,
    components: { Alerts, Failures, FollowUps, FourWays, Objective, Objectives, Sizes, Sum, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
