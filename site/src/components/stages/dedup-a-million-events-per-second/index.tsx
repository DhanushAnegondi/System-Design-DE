import { BoardDeck } from "@/components/boards/deck";
import { BoardView } from "@/components/boards/view";
import type { PageParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { oneIdea } from "./boards";
import { BloomRates, ExactCode, FilterValue, KeyGroups, Outcomes, PeakOutcomes, StateBudget } from "./data";
import { DedupStage } from "./stage";

export default function parts(): PageParts {
  return {
    top: (
      <div data-wide className="mt-3 min-w-0 [&>div>:first-child]:mx-auto [&>div>:first-child]:w-fit">
        <p className="mb-2 text-body">Press Next to see which deliveries pass exact state and an hourly Bloom filter.</p>
        <BoardView
          staticView={
            <div className="mx-auto max-w-[1032px]">
              <BoardDeck label="Event deduplication boards" boards={[
                oneIdea,
                productionEntry("dedup-a-million-events-per-second", "The live path trims retries. The raw path gives the repair job every delivery."),
              ]} />
            </div>
          }
          interactiveView={<DedupStage />}
        />
      </div>
    ),
    components: { BloomRates, ExactCode, FilterValue, KeyGroups, Outcomes, PeakOutcomes, StateBudget },
  };
}
