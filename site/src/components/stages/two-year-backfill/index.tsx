import { BoardDeck } from "@/components/boards/deck";
import { BoardView } from "@/components/boards/view";
import type { PageParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { ProductionBoard } from "@/components/preview/production-board";
import { switched } from "@/content/arch/two-year-backfill";
import { phases } from "./boards";
import { CatchUp, EarlyFaults, History, LateFaults, Reading, Scale, Tables } from "./data";
import { OrderStage } from "./stage";

export default function parts(): PageParts {
  return {
    top: (
      <div data-wide className="mt-3 min-w-0 [&>div>:first-child]:mx-auto [&>div>:first-child]:w-fit">
        {/* First screen: the one thing to try and what it shows. A question page has no lede of its own. */}
        <p className="mb-2 text-center text-body">Try it: choose Interactive and press Next three times to watch an old change fail to overwrite a newer one.</p>
        <BoardView
          staticView={
            <div className="mx-auto max-w-[1032px]">
              <BoardDeck
                label="Backfill boards"
                boards={[
                  phases,
                  productionEntry("two-year-backfill", "Before the switch: the new table is built beside the live one, and finance reads the old table."),
                  { id: "after", label: "After the switch", caption: "After the switch: only what the finance view reads has changed.", content: <ProductionBoard topic={switched} /> },
                ]}
              />
            </div>
          }
          interactiveView={<OrderStage />}
        />
      </div>
    ),
    // A numbered list shows no numbers under the article's own styles.
    components: { History, Reading, CatchUp, Scale, Tables, EarlyFaults, LateFaults, ol: (props) => <ol className="mt-4 list-decimal pl-6" {...props} /> },
  };
}
