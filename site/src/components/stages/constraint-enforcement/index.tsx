import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { ruleBoards } from "./boards";
import { Card, LoadRuns, LockModes, RuleKinds, ScaleCost, SlipsPast, WhichOne } from "./data";
import { trace } from "./scenes";
import { BatchStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Reject a bad row before readers see it.",
    walk: { label: "What lands from ten rows walkthrough", empty: "Ten rows are staged, and the rides table holds one ride.", fit: true },
    boards: <BoardDeck label="Constraint boards" boards={[...ruleBoards, productionEntry("constraint-enforcement", "Files and the app write rides into one database with its rules; rejects wait for a person; jobs and a report read.")]} />,
    stage: <BatchStage />,
    components: { Card, LoadRuns, LockModes, RuleKinds, ScaleCost, SlipsPast, WhichOne },
  };
}
