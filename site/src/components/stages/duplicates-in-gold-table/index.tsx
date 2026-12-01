import { BoardDeck } from "@/components/boards/deck";
import { BoardView } from "@/components/boards/view";
import type { PageParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { oneIdea } from "./boards";
import { Blast, Checks, Faults, FirstLook, GoldCopies, Hypotheses, PerDay, Proof, RepairChoice, Sql, Tables } from "./data";
import { IncidentStage } from "./stage";

export default function parts(): PageParts {
  return {
    top: (
      <div data-wide className="mt-3 min-w-0 [&>div>:first-child]:mx-auto [&>div>:first-child]:w-fit">
        {/* First screen: the one thing to try and what it shows. A question page has no lede of its own. */}
        <p className="mb-2 text-center text-body">Try it: choose Interactive, then press Next to follow ride r103 through the incident.</p>
        <BoardView
          staticView={
            <div className="mx-auto max-w-[1032px]">
              <BoardDeck
                label="Duplicate rows boards"
                boards={[oneIdea, productionEntry("duplicates-in-gold-table", "The stations load wrote a second row for s7, and the build joins every ride to both rows.")]}
              />
            </div>
          }
          interactiveView={<IncidentStage />}
        />
      </div>
    ),
    // A numbered list shows no numbers under the article's own styles.
    components: { Blast, Checks, Faults, FirstLook, GoldCopies, Hypotheses, PerDay, Proof, RepairChoice, Sql, Tables, ol: (props) => <ol className="mt-4 list-decimal pl-6" {...props} /> },
  };
}
