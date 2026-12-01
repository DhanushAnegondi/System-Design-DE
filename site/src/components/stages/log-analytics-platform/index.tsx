import { BoardDeck } from "@/components/boards/deck";
import { BoardView } from "@/components/boards/view";
import type { PageParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { oneIdea } from "./boards";
import { Choices, Dates, Faults, Layouts, LogTables, Reads, Scale, Scans, Size, Warm } from "./data";
import { DayStage } from "./stage";

export default function parts(): PageParts {
  return {
    top: (
      <div data-wide className="mt-3 min-w-0 [&>div>:first-child]:mx-auto [&>div>:first-child]:w-fit">
        {/* First screen: the one thing to try and what it shows. A question page has no lede of its own. */}
        <p className="mb-2 text-center text-body">Try it: choose Interactive, then press Next to follow 14 March from its first minute to the day its files leave storage.</p>
        <BoardView
          staticView={
            <div className="mx-auto max-w-[1032px]">
              <BoardDeck
                label="Log analytics boards"
                boards={[oneIdea, productionEntry("log-analytics-platform", "Collectors write Kafka, a sink writes the table, one job maintains it, and Snowflake warehouses read it through an API.")]}
              />
            </div>
          }
          interactiveView={<DayStage />}
        />
      </div>
    ),
    // A numbered list shows no numbers under the article's own styles.
    components: {
      Choices, Dates, Faults, Layouts, LogTables, Reads, Scale, Scans, Size, Warm,
      ol: (props) => <ol className="mt-4 list-decimal pl-6" {...props} />,
    },
  };
}
