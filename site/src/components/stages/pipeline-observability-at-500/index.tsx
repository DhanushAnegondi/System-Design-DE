import { BoardDeck } from "@/components/boards/deck";
import { BoardView } from "@/components/boards/view";
import type { PageParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { oneIdea } from "./boards";
import {
  Cases, Choices, DeadlineSql, DeliverSql, CyclesSql, Faults, GenerateSql, Hold, PageTierSql, PartialIndexSql, RoutingChoices, RootsRow, RootsSql, SchemaSql, Scale, Size, Slo, SloSql, Tables,
  UnwatchedSql,
} from "./data";
import { NightStage } from "./stage";

export default function parts(): PageParts {
  return {
    top: (
      <div data-wide className="mt-3 min-w-0 [&>div>:first-child]:mx-auto [&>div>:first-child]:w-fit">
        {/* First screen: the one thing to try and what it shows. A question page has no lede of its own. */}
        <p className="mb-2 text-center text-body">Try it: choose Interactive, then press Next to follow one night from the first late period to the end of the hold.</p>
        <BoardView
          staticView={
            <div className="mx-auto max-w-[1032px]">
              <BoardDeck
                label="Observability boards"
                boards={[oneIdea, productionEntry("pipeline-observability-at-500", "A registry and a generator write what is owed, runs mark it delivered, and one evaluator groups the late periods into alerts.")]}
              />
            </div>
          }
          interactiveView={<NightStage />}
        />
      </div>
    ),
    // A numbered list shows no numbers under the article's own styles.
    components: {
      Cases, Choices, CyclesSql, DeadlineSql, DeliverSql, Faults, GenerateSql, Hold, PageTierSql, PartialIndexSql, RoutingChoices, RootsRow, RootsSql, SchemaSql, Scale, Size, Slo, SloSql, Tables, UnwatchedSql,
      ol: (props) => <ol className="mt-4 list-decimal pl-6" {...props} />,
    },
  };
}
