import { BoardDeck } from "@/components/boards/deck";
import { BoardView } from "@/components/boards/view";
import type { PageParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { oneIdea } from "./boards";
import { AppCopies, Choices, Clocks, Faults, PipelineCopies, Scale, Size, StreamCopies, Tables } from "./data";
import { RequestStage } from "./stage";

export default function parts(): PageParts {
  return {
    top: (
      <div data-wide className="mt-3 min-w-0 [&>div>:first-child]:mx-auto [&>div>:first-child]:w-fit">
        {/* First screen: the one thing to try and what it shows. A question page has no lede of its own. */}
        <p className="mb-2 text-center text-body">Try it: choose Interactive, then press Next to follow one deletion request from the first delete to the last clock.</p>
        <BoardView
          staticView={
            <div className="mx-auto max-w-[1032px]">
              <BoardDeck
                label="Deletion boards"
                boards={[oneIdea, productionEntry("delete-a-user-everywhere", "A privacy app writes the request, and one erasure job deletes in or waits out each copy, then checks it by rider id.")]}
              />
            </div>
          }
          interactiveView={<RequestStage />}
        />
      </div>
    ),
    // A numbered list shows no numbers under the article's own styles.
    components: {
      AppCopies, Choices, Clocks, Faults, PipelineCopies, Scale, Size, StreamCopies, Tables,
      ol: (props) => <ol className="mt-4 list-decimal pl-6" {...props} />,
    },
  };
}
