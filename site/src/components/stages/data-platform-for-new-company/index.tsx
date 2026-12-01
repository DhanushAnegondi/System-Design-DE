import { BoardDeck } from "@/components/boards/deck";
import { BoardView } from "@/components/boards/view";
import type { PageParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { accounts, oneIdea } from "./boards";
import { Cost, EnvChoices, Faults, Feed, Month, Objectives, RegionChoices, Roles, Scale, ServiceChoices, Size } from "./data";
import { NightStage } from "./stage";

export default function parts(): PageParts {
  return {
    top: (
      <div data-wide className="mt-3 min-w-0 [&>div>:first-child]:mx-auto [&>div>:first-child]:w-fit">
        {/* First screen: the one thing to try and what it shows. A question page has no lede of its own. */}
        <p className="mb-2 text-center text-body">Try it: choose Interactive, press Next to follow a release through one night, then switch the variant.</p>
        <BoardView
          staticView={
            <div className="mx-auto max-w-[1032px]">
              <BoardDeck
                label="Platform boards"
                boards={[oneIdea, accounts, productionEntry("data-platform-for-new-company", "The app writes PostgreSQL, and a connector, a loader task and dbt write the warehouse that the dashboard and analysts read.")]}
              />
            </div>
          }
          interactiveView={<NightStage />}
        />
      </div>
    ),
    // A numbered list shows no numbers under the article's own styles.
    components: {
      Cost, EnvChoices, Faults, Feed, Month, Objectives, RegionChoices, Roles, Scale, ServiceChoices, Size,
      ol: (props) => <ol className="mt-4 list-decimal pl-6" {...props} />,
    },
  };
}
