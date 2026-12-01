import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { skewBoards } from "./boards";
import { Card, ScaleCost, Stations, Tuesdays, WhichOne } from "./data";
import { trace } from "./scenes";
import { LateStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Spot an uneven or late dataset before its readers do.",
    walk: { label: "Which events missed Monday walkthrough", empty: "Monday is about to close.", fit: true },
    boards: <BoardDeck label="Skew and late data boards" boards={[...skewBoards, productionEntry("skew-and-late-data-detection", "A close job publishes each day, a restate job adds what came late, and a check job watches both.")]} />,
    stage: <LateStage />,
    components: { Card, ScaleCost, Stations, Tuesdays, WhichOne, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
