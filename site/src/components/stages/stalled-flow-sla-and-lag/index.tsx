import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { stallBoards } from "./boards";
import { Command, Deadlines, Estimate, LagByCheck, PracticeAnswer, PracticeRows, StationSql, Stations, Waiting } from "./data";
import { trace } from "./scenes";
import { StallStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_patterns.py", command: "uv run python scripts/capture_patterns.py p30" },
    lede: "The station map shows old numbers and nothing has logged an error. Learn to tell whether data stopped, is late or is falling behind.",
    walk: { label: "Seven check walkthrough", empty: "Step through the seven checks and read the command's output.", fit: true, room: "min-h-96 sm:min-h-84" },
    boards: <BoardDeck label="Stall boards" boards={[...stallBoards, productionEntry("stalled-flow-sla-and-lag", "A monitor on its own schedule asks the questions, not the pipeline it watches.")]} />,
    stage: <StallStage />,
    components: { Command, Deadlines, Estimate, LagByCheck, PracticeAnswer, PracticeRows, StationSql, Stations, Waiting },
  };
}
