import { BoardDeck } from "@/components/boards/deck";
import { BoardView } from "@/components/boards/view";
import type { PageParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { ProductionBoard } from "@/components/preview/production-board";
import { small } from "@/content/arch/exactly-once-kafka-to-warehouse";
import { promises } from "./boards";
import { Boundaries, Choice, Faults, Load, Tables } from "./data";
import { OrderStage } from "./stage";

export default function parts(): PageParts {
  return {
    top: (
      <div data-wide className="mt-3 min-w-0 [&>div>:first-child]:mx-auto [&>div>:first-child]:w-fit">
        {/* First screen: the one thing to try and what it shows. A question page has no lede of its own. */}
        <p className="mb-2 text-center text-body">Try it: choose Interactive, step to the end, then lose the token.</p>
        <BoardView
          staticView={
            <div className="mx-auto max-w-[1032px]">
              <BoardDeck
                label="Kafka to warehouse boards"
                boards={[
                  promises,
                  { id: "small", label: "Small setup", caption: "No Kafka: a scheduled job exports the outbox as files and COPY loads them.", content: <ProductionBoard topic={small} /> },
                  productionEntry("exactly-once-kafka-to-warehouse", "The service publishes through an outbox, the connector loads raw rows, and one task writes everything readers see."),
                ]}
              />
            </div>
          }
          interactiveView={<OrderStage />}
        />
      </div>
    ),
    // A numbered list shows no numbers under the article's own styles.
    components: { Boundaries, Choice, Faults, Load, Tables, ol: (props) => <ol className="mt-4 list-decimal pl-6" {...props} /> },
  };
}
