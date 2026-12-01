import { BoardDeck } from "@/components/boards/deck";
import { BoardView } from "@/components/boards/view";
import type { PageParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { ProductionBoard } from "@/components/preview/production-board";
import { small } from "@/content/arch/late-clickstream-events";
import { oneHour } from "./boards";
import { Delays, Faults, Load, Policies, Scale, Tables } from "./data";
import { HourStage } from "./stage";

export default function parts(): PageParts {
  return {
    top: (
      <div data-wide className="mt-3 min-w-0 [&>div>:first-child]:mx-auto [&>div>:first-child]:w-fit">
        {/* First screen: the one thing to try and what it shows. A question page has no lede of its own. */}
        <p className="mb-2 text-center text-body">Try it: choose Interactive, press Next to the end, then switch the policy.</p>
        <BoardView
          staticView={
            <div className="mx-auto max-w-[1032px]">
              <BoardDeck
                label="Late views boards"
                boards={[
                  oneHour,
                  { id: "small", label: "Small setup", caption: "The trade: a number is only as fresh as the last recount, a few minutes old.", content: <ProductionBoard topic={small} /> },
                  productionEntry("late-clickstream-events", "Views reach one log, and two jobs read it apart: one counts live, one keeps every view for the close."),
                ]}
              />
            </div>
          }
          interactiveView={<HourStage />}
        />
      </div>
    ),
    // A numbered list shows no numbers under the article's own styles.
    components: { Delays, Faults, Load, Policies, Scale, Tables, ol: (props) => <ol className="mt-4 list-decimal pl-6" {...props} /> },
  };
}
