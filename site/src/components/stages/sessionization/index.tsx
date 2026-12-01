import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { sessionBoards } from "./boards";
import { Boundary, DeleteSql, Estimate, Heartbeat, Inputs, PracticeAnswer, PracticeEvents, Reruns, SessionSql, StepsTable, WindowSql } from "./data";
import { LateEvent } from "./picker";
import { trace } from "./scenes";
import { SessionStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_patterns.py", command: "uv run python scripts/capture_patterns.py p15" },
    lede: "Turn a stream of taps into visits, and keep those visits right when an event shows up late.",
    walk: { label: "A late event joins two visits walkthrough", empty: "Four of rider u1's events are in.", fit: true },
    boards: <BoardDeck label="Sessionization boards" boards={[...sessionBoards, productionEntry("sessionization", "Visits for reports and a quicker live view, with the apps, APIs, stores, privacy path and alerts around them.")]} />,
    stage: <SessionStage />,
    components: { Boundary, DeleteSql, Estimate, Heartbeat, Inputs, LateEvent, PracticeAnswer, PracticeEvents, Reruns, SessionSql, StepsTable, WindowSql },
  };
}
