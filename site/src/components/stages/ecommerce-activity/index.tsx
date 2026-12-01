import { BoardDeck } from "@/components/boards/deck";
import { BoardView } from "@/components/boards/view";
import type { PageParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { pathBoards } from "./boards";
import { EventFaults, EventTables, Kept, PipelineFaults, Rates, ReportTables, TenTimes } from "./data";
import { VisitStage } from "./stage";

export default function parts(): PageParts {
  return {
    top: (
      <div data-wide className="mt-3 min-w-0 [&>div>:first-child]:mx-auto [&>div>:first-child]:w-fit">
        {/* First screen: the one thing to try and what it shows. A question page has no lede of its own. */}
        <p className="mb-2 text-center text-body">Try it: choose Interactive and press Next four times to see a resent event counted once by day and twice live.</p>
        <BoardView
          staticView={
            <div className="mx-auto max-w-[1032px]">
              <BoardDeck label="Shopper event boards" boards={[...pathBoards, productionEntry("ecommerce-activity", "The shop's apps, a collector, one log read twice, and a separate nightly copy of orders.")]} />
            </div>
          }
          interactiveView={<VisitStage />}
        />
      </div>
    ),
    // A numbered list shows no numbers under the article's own styles.
    components: { Rates, Kept, TenTimes, EventTables, ReportTables, EventFaults, PipelineFaults, ol: (props) => <ol className="mt-4 list-decimal pl-6" {...props} /> },
  };
}
