import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { versionsBoard } from "./boards";
import { Failures, FollowUps, IdTime, TwoWriters, VacuumTime } from "./data";
import { trace } from "./scenes";
import { RowStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        See how a report and a refund can use the same row at once, and what two writers must do to keep both changes.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "One row, two readers walkthrough", empty: "One row for rider r7, one report, one refund.", fit: true },
    boards: <BoardDeck label="Row version boards" boards={[versionsBoard, productionEntry("postgres-mvcc", "The app writes, finance reads a copy of the totals, and a monitoring job watches the database.")]} />,
    stage: <RowStage />,
    components: { Failures, FollowUps, IdTime, TwoWriters, VacuumTime },
  };
}
