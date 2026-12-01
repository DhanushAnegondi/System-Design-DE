import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { copyBoards } from "./boards";
import { Crash, Estimate, Guessing, Joins, NewColumn, NewKey, PracticeAnswer, PracticeRows, ReadSql, Rules, Snapshot, Where } from "./data";
import { Picker } from "./picker";
import { trace } from "./scenes";
import { CopyStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_patterns.py", command: "uv run python scripts/capture_patterns.py p02" },
    lede: "Analysts need the rows about riders, not the riders themselves. See how to copy data and hide what should not travel.",
    walk: { label: "Nine step copy walkthrough", empty: "Step through the copy runs and watch what each one leaves behind.", fit: true, room: "min-h-34" },
    boards: <BoardDeck label="Copy boards" boards={[...copyBoards, productionEntry("replication-with-transformation", "From the rider's sign-up form to the analyst's report, with the key kept in its own store.")]} />,
    stage: <CopyStage />,
    components: { Crash, Estimate, Guessing, Joins, NewColumn, NewKey, Picker, PracticeAnswer, PracticeRows, ReadSql, Rules, Snapshot, Where },
  };
}
