import { BoardDeck } from "@/components/boards/deck";
import { BoardView } from "@/components/boards/view";
import type { PageParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { oneIdea } from "./boards";
import { Budget, Cadence, Choices, Faults, Outages, Scale, Size } from "./data";
import { FeedStage } from "./stage";

export default function parts(): PageParts {
  return {
    top: (
      <div data-wide className="mt-3 min-w-0 [&>div>:first-child]:mx-auto [&>div>:first-child]:w-fit">
        {/* First screen: the one thing to try and what it shows. A question page has no lede of its own. */}
        <p className="mb-2 text-center text-body">Try it: choose Interactive, press Next to follow one ride, the first copy and an outage, then switch the variant.</p>
        <BoardView
          staticView={
            <div className="mx-auto max-w-[1032px]">
              <BoardDeck
                label="Replication boards"
                boards={[oneIdea, productionEntry("replicate-oltp-to-lake", "The app writes PostgreSQL, a capture appends its changes, and one task applies them to the lake table that readers query.")]}
              />
            </div>
          }
          interactiveView={<FeedStage />}
        />
      </div>
    ),
    // A numbered list shows no numbers under the article's own styles.
    components: {
      Budget, Cadence, Choices, Faults, Outages, Scale, Size,
      ol: (props) => <ol className="mt-4 list-decimal pl-6" {...props} />,
    },
  };
}
