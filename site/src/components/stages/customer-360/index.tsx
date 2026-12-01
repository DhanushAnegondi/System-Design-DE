import { BoardDeck } from "@/components/boards/deck";
import { BoardView } from "@/components/boards/view";
import type { PageParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { ideaBoards } from "./boards";
import { Daily, MatchFaults, Matching, OutputTables, RunFaults, SamRecords, StateTables } from "./data";
import { SamStage } from "./stage";

export default function parts(): PageParts {
  return {
    top: (
      <div data-wide className="mt-3 min-w-0 [&>div>:first-child]:mx-auto [&>div>:first-child]:w-fit">
        <p data-try="" className="mx-auto mb-2 max-w-2xl text-center text-body">
          Choose <b>Interactive</b>, then <b>Merge</b>, to see three of Sam&apos;s four records become one customer.
        </p>
        <BoardView
          staticView={
            <div className="mx-auto max-w-[1032px]">
              <BoardDeck label="Customer 360 boards" boards={[...ideaBoards, productionEntry("customer-360", "Source changes land in Snowflake, one task resolves them, and a publisher sends profiles to the support screen.")]} />
            </div>
          }
          interactiveView={<SamStage />}
        />
      </div>
    ),
    // A numbered list shows no numbers under the article's own styles.
    components: { SamRecords, Matching, Daily, StateTables, OutputTables, MatchFaults, RunFaults, ol: (props) => <ol className="mt-4 list-decimal pl-6" {...props} /> },
  };
}
