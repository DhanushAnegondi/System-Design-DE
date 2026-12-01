import { BoardDeck } from "@/components/boards";
import { Estimate } from "@/components/page/estimate";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { boards } from "./boards";
import {
  Cases, Consume, Edges, LateAnswer, LateCommit, LogLines, LogReads, moments, ProcedureSql, Records, ReplaySql,
  RetryAnswer, SetupSql, Targets, TaskSql, Watermark, WatermarkSql, WhenToUse,
} from "./data";
import { stepMs, trace } from "./scenes";
import { CdcStage } from "./stage";

// The route and slug keep the page's first name, so links to it still work.
const slug = "cdc-wal-debezium";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_cdc_methods.py", command: "uv run python scripts/capture_cdc_methods.py" },
    lede: "Keep a copy of your orders in step with every new, changed and removed row, and know what a failed or late run does.",
    walk: { label: "A stream and its task", empty: "The stream has not been read yet.", fit: true, ms: stepMs },
    boards: <BoardDeck label="Change data capture boards" boards={[...boards, productionEntry(slug, "Every load step has a program that does the writing.")]} />,
    stage: <CdcStage moments={moments()} />,
    components: {
      Cases, Consume, Edges, LateAnswer, LateCommit, LogLines, LogReads, ProcedureSql, Records, ReplaySql,
      RetryAnswer, SetupSql, Targets, TaskSql, Watermark, WatermarkSql, WhenToUse,
      Size: () => <Estimate topic={slug} />,
    },
  };
}
