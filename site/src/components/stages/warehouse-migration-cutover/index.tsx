import { BoardDeck } from "@/components/boards/deck";
import { BoardView } from "@/components/boards/view";
import type { PageParts } from "@/components/page/topic-page";
import { ProductionBoard } from "@/components/preview/production-board";
import { productionEntry } from "@/components/preview/production-entry";
import { switchBoard } from "@/content/arch/warehouse-migration-cutover";
import { oneIdea } from "./boards";
import { Choices, Cost, Faults, Ladder, Limits, Sizes, States, Tables, Whole } from "./data";
import { MigrationStage } from "./stage";

export default function parts(): PageParts {
  return {
    top: (
      <div data-wide className="mt-3 min-w-0 [&>div>:first-child]:mx-auto [&>div>:first-child]:w-fit">
        {/* First screen: the one thing to try and what it shows. A question page has no lede of its own. */}
        <p className="mb-2 text-center text-body">Try it: choose Interactive, press Next through the migration, then pick a choice.</p>
        <BoardView
          staticView={
            <div className="mx-auto max-w-[1032px]">
              <BoardDeck
                label="Migration boards"
                boards={[
                  oneIdea,
                  { id: "switch", label: "The switch", caption: "The cutover tool writes one pointer row; the API reads it on every request and answers from the side it names.", content: <ProductionBoard topic={switchBoard} /> },
                  productionEntry("warehouse-migration-cutover", "Airflow starts each job; both sides read one batch, and the reconcile job compares them. The switch tab shows how readers move."),
                ]}
              />
            </div>
          }
          interactiveView={<MigrationStage />}
        />
      </div>
    ),
    // A numbered list shows no numbers under the article's own styles.
    components: {
      Choices, Cost, Faults, Ladder, Limits, Sizes, States, Tables, Whole,
      ol: (props) => <ol className="mt-4 list-decimal pl-6" {...props} />,
    },
  };
}
