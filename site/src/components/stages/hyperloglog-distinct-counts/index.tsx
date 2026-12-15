import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { hllBoards } from "./boards";
import { Card, Daily, Engines, HllCode, Overlaps, Sizing, Week } from "./data";
import { trace } from "./scenes";
import { HllStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Count each rider once across days and countries, in a few kilobytes, and know how far off the count can be.",
    walk: { label: "Two days in 16 registers walkthrough", empty: "Sixteen empty registers wait for Monday's app opens.", fit: true },
    boards: <BoardDeck label="HyperLogLog boards" boards={[...hllBoards, productionEntry("hyperloglog-distinct-counts", "App opens land in an events table; a daily job writes one sketch per country, and the uniques API merges them for any range.")]} />,
    stage: <HllStage />,
    components: { Card, Daily, Engines, HllCode, Overlaps, Sizing, Week, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
