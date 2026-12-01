import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { compactionBoards } from "./boards";
import { Breaks, Choose, Estimate, Printed, Rewrite, Sizes, Stale } from "./data";
import { trace } from "./scenes";
import { FileStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "See why files multiply, what they cost, and when to compact.",
    walk: { label: "Live and stored files walkthrough", empty: "Thirty appends left 10 small files in each of 3 days.", fit: true },
    boards: <BoardDeck label="Small files boards" boards={[...compactionBoards, productionEntry("small-files-and-compaction", "A job compacts the small files, and alerts watch.")]} />,
    stage: <FileStage />,
    components: { Breaks, Choose, Estimate, Printed, Rewrite, Sizes, Stale, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
