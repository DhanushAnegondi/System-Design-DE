import { BoardDeck } from "@/components/boards/deck";
import { BoardView } from "@/components/boards/view";
import type { PageParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { oneIdea } from "./boards";
import {
  AttemptTables, BillingTables, Choices, DeadlineSql, DifferenceRows, DifferenceSql, Faults, FailedChecks, FirstLoad, GateSql, LineChecks, PublishSql, PublishTables, Response, Scale, SchemaSql, Size,
  TotalChecks,
} from "./data";
import { DayStage } from "./stage";

export default function parts(): PageParts {
  return {
    top: (
      <div data-wide className="mt-3 min-w-0 [&>div>:first-child]:mx-auto [&>div>:first-child]:w-fit">
        {/* First screen: the one thing to try and what it shows. A question page has no lede of its own. */}
        <p className="mb-2 text-center text-body">Try it: choose Interactive, then press Next to follow one day through a failed attempt, a good one and a correction.</p>
        <BoardView
          staticView={
            <div className="mx-auto max-w-[1032px]">
              <BoardDeck
                label="Revenue gate boards"
                boards={[oneIdea, productionEntry("revenue-table-quality-gate", "Billing closes the day, an attempt is gated against its totals, and one publish statement refuses what the gate did not pass.")]}
              />
            </div>
          }
          interactiveView={<DayStage />}
        />
      </div>
    ),
    // A numbered list shows no numbers under the article's own styles.
    components: {
      AttemptTables, BillingTables, Choices, DeadlineSql, DifferenceRows, DifferenceSql, Faults, FailedChecks, FirstLoad, GateSql, LineChecks, PublishSql, PublishTables, Response, Scale, SchemaSql, Size, TotalChecks,
      ol: (props) => <ol className="mt-4 list-decimal pl-6" {...props} />,
    },
  };
}
