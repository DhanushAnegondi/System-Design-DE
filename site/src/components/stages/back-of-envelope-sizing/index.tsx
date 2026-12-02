import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { sizingBoards } from "./boards";
import { CatchUp, Freshness, Keeping, Lake, Memory, PracticeAnswer, Slices, TenTimes, Traffic, WhichWay } from "./data";
import { trace } from "./scenes";
import { SizingStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Turn a few stated assumptions into events a second, disk and slice counts.",
    walk: { label: "The sizing chain walkthrough", empty: "The assumptions are written down and nothing is multiplied yet.", fit: true },
    boards: <BoardDeck label="Sizing boards" boards={[...sizingBoards, productionEntry("back-of-envelope-sizing", "Events go through one stream to a fast live path for riders and a slow path to the lake.")]} />,
    stage: <SizingStage />,
    components: { CatchUp, Freshness, Keeping, Lake, Memory, PracticeAnswer, Slices, TenTimes, Traffic, WhichWay, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
