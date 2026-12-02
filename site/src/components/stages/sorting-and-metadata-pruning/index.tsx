import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { orderBoards } from "./boards";
import { Card, FilesOpened, ScaleCounts, WhichBeyond, WhichOrder } from "./data";
import { trace } from "./scenes";
import { FilesStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Skip files using order and statistics.",
    walk: { label: "Which files a filter opens walkthrough", empty: "The same 300 rides sit in 6 files.", fit: true },
    boards: <BoardDeck label="Sorting boards" boards={[...orderBoards, productionEntry("sorting-and-metadata-pruning", "A load job that sorts what it writes, a re-sort job that tidies up, and a check that watches the files opened.")]} />,
    stage: <FilesStage />,
    components: { Card, FilesOpened, ScaleCounts, WhichBeyond, WhichOrder, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
