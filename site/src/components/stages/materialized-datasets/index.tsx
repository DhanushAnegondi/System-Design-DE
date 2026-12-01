import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { ideaBoards } from "./boards";
import { Card, MarkedDays, RowsRead, WhichOne } from "./data";
import { trace } from "./scenes";
import { SummaryStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Store an answer, say how old it is, and keep it true.",
    walk: { label: "Where a new ride goes walkthrough", empty: "The summary and the rides agree on 100 rides and 1450.", fit: true },
    boards: <BoardDeck label="Summary boards" boards={[...ideaBoards, productionEntry("materialized-datasets", "Rides and their marks in one database, a job that redoes changed days, and a screen that shows how old its numbers are.")]} />,
    stage: <SummaryStage />,
    components: { Card, MarkedDays, RowsRead, WhichOne, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
