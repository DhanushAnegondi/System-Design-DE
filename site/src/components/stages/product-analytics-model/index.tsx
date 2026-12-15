import { BoardDeck } from "@/components/boards/deck";
import { BoardView } from "@/components/boards/view";
import type { PageParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { oneIdea } from "./boards";
import {
  BuildSql, ByPlan, Clarify, Faults, History, Hostile, Late, Method, Metrics, OnePlay, People, RetentionSql, Scale, Size, Tables, Traps, Zones,
} from "./data";
import { MonthStage } from "./stage";

export default function parts(): PageParts {
  return {
    top: (
      <div data-wide className="mt-3 min-w-0 [&>div>:first-child]:mx-auto [&>div>:first-child]:w-fit">
        {/* First screen: the one thing to try and what it shows. A question page has no lede of its own. */}
        <p className="mb-2 text-body">{"Try it: press Next to see each trap's wrong answer beside the model's answer."}</p>
        <BoardView
          staticView={
            <div className="mx-auto max-w-[1032px]">
              <BoardDeck
                label="Music analytics boards"
                boards={[oneIdea, productionEntry("product-analytics-model", "The app's events land raw, a daily build models plays and listener-days, and a rebuild replaces the local days a late batch touches.")]}
              />
            </div>
          }
          interactiveView={<MonthStage />}
        />
      </div>
    ),
    // A numbered list shows no numbers under the article's own styles.
    components: {
      BuildSql, ByPlan, Clarify, Faults, History, Hostile, Late, Method, Metrics, OnePlay, People, RetentionSql, Scale, Size, Tables, Traps, Zones,
      ol: (props) => <ol className="mt-4 list-decimal pl-6" {...props} />,
    },
  };
}
