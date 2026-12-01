import { BoardDeck } from "@/components/boards/deck";
import { BoardView } from "@/components/boards/view";
import type { PageParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { oneIdea } from "./boards";
import { Causes, Choices, DayExample, Definitions, Faults, MoreChoices, Scale, Size, States } from "./data";
import { HourStage } from "./stage";

export default function parts(): PageParts {
  return {
    top: (
      <div data-wide className="mt-3 min-w-0 [&>div>:first-child]:mx-auto [&>div>:first-child]:w-fit">
        {/* First screen: the one thing to try and what it shows. A question page has no lede of its own. */}
        <p className="mb-2 text-center text-body">Try it: choose Interactive, then press Next to follow the 18:00 hour from the live figure to a final day.</p>
        <BoardView
          staticView={
            <div className="mx-auto max-w-[1032px]">
              <BoardDeck
                label="Metrics boards"
                boards={[oneIdea, productionEntry("food-delivery-metrics", "One API writes the orders and their events, the live path counts the events, and the daily path counts the rows and decides a finished day.")]}
              />
            </div>
          }
          interactiveView={<HourStage />}
        />
      </div>
    ),
    // A numbered list shows no numbers under the article's own styles.
    components: {
      Causes, Choices, DayExample, Definitions, Faults, MoreChoices, Scale, Size, States,
      ol: (props) => <ol className="mt-4 list-decimal pl-6" {...props} />,
    },
  };
}
