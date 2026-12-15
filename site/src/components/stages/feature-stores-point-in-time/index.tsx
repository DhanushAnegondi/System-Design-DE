import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { featureBoards } from "./boards";
import { Card, FeatureCode, Leak, Sizing, Skew, ThreeJoins } from "./data";
import { trace } from "./scenes";
import { FeatureStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Give every training row the feature value the model could have read at that moment, and serve the same value online.",
    walk: { label: "One card's feature rows walkthrough", empty: "One card's payments, each writing a feature row that reaches the online store a few seconds later.", fit: true },
    boards: <BoardDeck label="Feature store boards" boards={[...featureBoards, productionEntry("feature-stores-point-in-time", "A stream job writes each feature row to both stores; training joins the offline store as of each label's time, and a check compares what was served with the same join.")]} />,
    stage: <FeatureStage />,
    components: { Card, FeatureCode, Leak, Sizing, Skew, ThreeJoins, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
