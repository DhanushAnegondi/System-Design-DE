import { BoardDeck } from "@/components/boards/deck";
import { BoardView } from "@/components/boards/view";
import type { PageParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { oneIdea } from "./boards";
import { Bands, Blast, Causes, Faults, FirstLook, Tags, Ways } from "./data";
import { BillStage } from "./stage";

export default function parts(): PageParts {
  return {
    top: (
      <div data-wide className="mt-3 min-w-0 [&>div>:first-child]:mx-auto [&>div>:first-child]:w-fit">
        {/* First screen: the one thing to try and what it shows. A question page has no lede of its own. */}
        <p className="mb-2 text-center text-body">Try it: choose Interactive, then press Next to follow the daily credits through the incident.</p>
        <BoardView
          staticView={
            <div className="mx-auto max-w-[1032px]">
              <BoardDeck
                label="Warehouse bill boards"
                boards={[oneIdea, productionEntry("warehouse-bill-doubled", "One job writes the settings, one command runs the build, and the views and monitors tell the on-call engineer and finance.")]}
              />
            </div>
          }
          interactiveView={<BillStage />}
        />
      </div>
    ),
    // A numbered list shows no numbers under the article's own styles.
    components: { Bands, Blast, Causes, Faults, FirstLook, Tags, Ways, ol: (props) => <ol className="mt-4 list-decimal pl-6" {...props} /> },
  };
}
