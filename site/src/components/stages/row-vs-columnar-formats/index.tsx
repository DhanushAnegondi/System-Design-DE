import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { formatBoards } from "./boards";
import { Receipts, ScaleCost, SideBySide, WhichOne } from "./data";
import { trace } from "./scenes";
import { LayoutStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Pick a file format by how the data is written and how it is read.",
    walk: { label: "Two questions, two layouts walkthrough", empty: "Three rides are stored and nothing has been asked.", fit: true },
    boards: <BoardDeck label="File format boards" boards={[...formatBoards, productionEntry("row-vs-columnar-formats", "Rides arrive one at a time, raw files are kept, and a converter builds the table finance reads.")]} />,
    stage: <LayoutStage />,
    components: { Receipts, ScaleCost, SideBySide, WhichOne, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
