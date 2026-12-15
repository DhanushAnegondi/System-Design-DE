import { BoardDeck } from "@/components/boards";
import { loadViews } from "@/components/page/concept-data";
import type { TopicParts } from "@/components/page/topic-page";
import { ProductionBoard } from "@/components/preview/production-board";
import { IcebergBlock } from "@/components/proto/iceberg/iceberg-block";
import { arch } from "@/content/arch";
import { blockViews } from "@/lib/trace/client";
import { loadTraces } from "@/lib/trace/load";
import { buildIcebergBoards } from "./boards";

const TRACE = "concept-commit-overwrite";

export default function parts(): TopicParts {
  const trace = loadTraces().find((t) => t.id === TRACE);
  if (!trace) throw new Error(`no trace ${TRACE}`);
  const views = loadViews(trace);
  return {
    trace,
    lede: "Step through one commit to db.orders, then point at any file in the block to read what it holds.",
    walk: { label: "Commit walkthrough", empty: "The table does not exist yet." },
    // The captured boards first, then where the table sits in production (documented, not captured).
    boards: (
      <BoardDeck
        label="Iceberg commit boards"
        boards={[
          ...buildIcebergBoards(trace, views),
          {
            id: "production",
            label: "In production",
            caption: "The services around one Iceberg table, from the shop web app to the dashboard.",
            content: <ProductionBoard topic={arch["iceberg-one-commit"]} />,
          },
        ]}
      />
    ),
    stage: <IcebergBlock views={blockViews(views)} />,
  };
}
