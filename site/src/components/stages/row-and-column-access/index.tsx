import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { accessBoards } from "./boards";
import { Card, PlanFixture, ReaderCounts, WhichOne, ZoneShare } from "./data";
import { trace } from "./scenes";
import { AccessStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Limit which rows and columns a role can read.",
    walk: { label: "Who sees which rows walkthrough", empty: "Five rides in two zones are ready.", fit: true },
    boards: <BoardDeck label="Access boards" boards={[...accessBoards, productionEntry("row-and-column-access", "One database behind the web app, the analyst, the loader, the report job and the access check.")]} />,
    stage: <AccessStage />,
    // The article styles bullets only; this page's ordered steps need their numbers.
    components: { Card, PlanFixture, ReaderCounts, WhichOne, ZoneShare, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
