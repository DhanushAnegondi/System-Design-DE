import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { olapBoards } from "./boards";
import { Card, Engines, Grains, IndexCode, Inserts, Reads, Sizing, Stores } from "./data";
import { trace } from "./scenes";
import { OlapStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Serve fresh analytics to many users at once: see what a sort key, a merge, a rollup and an insert batch do inside ClickHouse, and how Druid and Pinot differ.",
    walk: { label: "A week of rides in one table walkthrough", empty: "An empty table waits for the first insert of the week.", fit: true },
    boards: <BoardDeck label="OLAP engine boards" boards={[...olapBoards, productionEntry("olap-engines-clickhouse-druid-pinot", "Ride events land in Kafka; a loader inserts a batch every 5 seconds into ClickHouse, a view keeps the hourly rollup, and the portal API reads both.")]} />,
    stage: <OlapStage />,
    components: { Card, Engines, Grains, IndexCode, Inserts, Reads, Sizing, Stores, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
