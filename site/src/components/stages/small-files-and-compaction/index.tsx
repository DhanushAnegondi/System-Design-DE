import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { ProductionBoard } from "@/components/preview/production-board";
import { productionEntry } from "@/components/preview/production-entry";
import { readBoard } from "@/content/arch/small-files-and-compaction";
import { compactionBoards } from "./boards";
import { Breaks, Choose, Estimate, Printed, Rewrite, Sizes, Stale } from "./data";
import { trace } from "./scenes";
import { FileStage } from "./stage";

// The query engine's read of the data files is drawn here, not on the production board, where it would cross two wires.
const readEntry = {
  id: "reads",
  label: "How readers read",
  caption: "In our design the query engine reads the log to choose a version, then that version's files.",
  content: <ProductionBoard topic={readBoard} />,
};

export default function parts(): TopicParts {
  return {
    trace,
    lede: "See why files multiply, what they cost, and when to compact.",
    walk: { label: "Live and stored files walkthrough", empty: "Thirty appends left 10 small files in each of 3 days.", fit: true },
    boards: <BoardDeck label="Small files boards" boards={[...compactionBoards, readEntry, productionEntry("small-files-and-compaction", "A job compacts the small files, and alerts watch. The engine's read of the data files is on the How readers read tab.")]} />,
    stage: <FileStage />,
    components: { Breaks, Choose, Estimate, Printed, Rewrite, Sizes, Stale, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
