import { BoardDeck } from "@/components/boards/deck";
import { BoardView } from "@/components/boards/view";
import type { PageParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { oneIdea } from "./boards";
import { Budget, Choices, Faults, Fallbacks, Freshness, Restart, Rules, Scale, Size, Stores, Tables } from "./data";
import { PaymentStage } from "./stage";

export default function parts(): PageParts {
  return {
    top: (
      <div data-wide className="mt-3 min-w-0 [&>div>:first-child]:mx-auto [&>div>:first-child]:w-fit">
        {/* First screen: the one thing to try and what it shows. A question page has no lede of its own. */}
        <p className="mb-2 text-center text-body">Try it: choose Interactive, press Next to follow payment p7001, then switch to a slow store.</p>
        <BoardView
          staticView={
            <div className="mx-auto max-w-[1032px]">
              <BoardDeck
                label="Fraud signal boards"
                boards={[oneIdea, productionEntry("payment-fraud-signals", "The API reads stored features and answers, the job keeps them fresh from the payment events, and every fallback is recorded.")]}
              />
            </div>
          }
          interactiveView={<PaymentStage />}
        />
      </div>
    ),
    // A numbered list shows no numbers under the article's own styles.
    components: {
      Budget, Choices, Faults, Fallbacks, Freshness, Restart, Rules, Scale, Size, Stores, Tables,
      ol: (props) => <ol className="mt-4 list-decimal pl-6" {...props} />,
    },
  };
}
