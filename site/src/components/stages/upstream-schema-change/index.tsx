import { BoardDeck } from "@/components/boards/deck";
import { BoardView } from "@/components/boards/view";
import type { PageParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { oneIdea } from "./boards";
import { Alerts, Blast, Faults, FirstLook, Hypotheses, Outcomes, Proof, RepairChoice, Records, Rides, Sql } from "./data";
import { IncidentStage } from "./stage";

export default function parts(): PageParts {
  return {
    top: (
      <div data-wide className="mt-3 min-w-0 [&>div>:first-child]:mx-auto [&>div>:first-child]:w-fit">
        {/* First screen: the one thing to try and what it shows. A question page has no lede of its own. */}
        <p className="mb-2 text-center text-body">Try it: choose Interactive, then press Next to follow the stuck record through the incident.</p>
        <BoardView
          staticView={
            <div className="mx-auto max-w-[1032px]">
              <BoardDeck
                label="Schema change boards"
                boards={[oneIdea, productionEntry("upstream-schema-change", "One record the loader cannot read stops its offset while the topic keeps growing.")]}
              />
            </div>
          }
          interactiveView={<IncidentStage />}
        />
      </div>
    ),
    // A numbered list shows no numbers under the article's own styles.
    components: { Alerts, Blast, Faults, FirstLook, Hypotheses, Outcomes, Proof, RepairChoice, Records, Rides, Sql, ol: (props) => <ol className="mt-4 list-decimal pl-6" {...props} /> },
  };
}
