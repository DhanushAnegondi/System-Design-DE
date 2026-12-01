import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { fileBoards } from "./boards";
import { Choose, Chunks, Codecs, Entries, GroupSizes, Printed, WhatBreaks } from "./data";
import { trace } from "./scenes";
import { RowGroupStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Follow column chunks, compression, statistics and skipping.
        <span className="mt-1 block">Try it: choose Interactive, pick One day, then switch from Day order to Shuffled.</span>
      </>
    ),
    walk: { label: "Which row groups a filter selects walkthrough", empty: "One file holds six days in six row groups.", fit: true },
    boards: <BoardDeck label="Parquet file boards" boards={[...fileBoards, productionEntry("parquet-inside", "A convert job writes Parquet files, a compaction job sorts and merges them, and a check watches their footers.")]} />,
    stage: <RowGroupStage />,
    components: { Choose, Chunks, Codecs, Entries, GroupSizes, Printed, WhatBreaks, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
