import { BoardDeck } from "@/components/boards/deck";
import { BoardView } from "@/components/boards/view";
import type { PageParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { oneIdea } from "./boards";
import { BillingTables, Choices, Example, Faults, Minute, PipelineTables, Scale, Size, State, Storage } from "./data";
import { DayStage } from "./stage";

export default function parts(): PageParts {
  return {
    top: (
      <div data-wide className="mt-3 min-w-0 [&>div>:first-child]:mx-auto [&>div>:first-child]:w-fit">
        {/* First screen: the one thing to try and what it shows. A question page has no lede of its own. */}
        <p className="mb-2 text-center text-body">Try it: choose Interactive, then press Next to follow ad a17 from its first minute to the correction of its bill.</p>
        <BoardView
          staticView={
            <div className="mx-auto max-w-[1032px]">
              <BoardDeck
                label="Ad click boards"
                boards={[oneIdea, productionEntry("ad-click-aggregation", "Collectors write Kafka, a stream job writes the dashboard store, a raw writer writes the lake table, and billing tasks recount the closed day.")]}
              />
            </div>
          }
          interactiveView={<DayStage />}
        />
      </div>
    ),
    // A numbered list shows no numbers under the article's own styles.
    components: {
      BillingTables, Choices, Example, Faults, Minute, PipelineTables, Scale, Size, State, Storage,
      ol: (props) => <ol className="mt-4 list-decimal pl-6" {...props} />,
    },
  };
}
