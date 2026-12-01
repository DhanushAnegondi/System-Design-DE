import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { planBoards } from "./boards";
import {
  Correlated, CorrelatedSql, Failures, ForcedLoop, ForcedPlan, JoinSql, LoadEndSql, MemorySql, PlanAfter,
  PlanBefore, Prepared, PreparedSql, ReportSql, Rollback, RollbackSql, Scans, Spill,
} from "./data";
import { trace } from "./scenes";
import { PlanStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Read a query plan, find the step where the guess and the truth part, and fix what caused it.
        <span className="mt-1 block">Try it: choose Interactive, step up the plan, then switch to After ANALYZE.</span>
      </>
    ),
    walk: { label: "One query plan walkthrough", empty: "A report joins one day of rides to payments, right after a load.", fit: true },
    boards: <BoardDeck label="Query plan boards" boards={[...planBoards, productionEntry("sql-execution-performance", "A load job analyzes what it loads, the report API reads, and a check watches the database log.")]} />,
    stage: <PlanStage />,
    components: {
      Correlated, CorrelatedSql, Failures, ForcedLoop, ForcedPlan, JoinSql, LoadEndSql, MemorySql, PlanAfter,
      PlanBefore, Prepared, PreparedSql, ReportSql, Rollback, RollbackSql, Scans, Spill,
      ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" />,
    },
  };
}
