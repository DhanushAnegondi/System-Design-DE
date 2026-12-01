import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { shapeBoards } from "./boards";
import { BreaksCopy, BreaksStores, Compare, SizeLoad, SizeReport } from "./data";
import { trace } from "./scenes";
import { StoresStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Choose relational, key-value, document or analytical storage from what you need to ask.
        <span className="mt-1 block">Try it: choose Interactive, then press Report to see what each store must read.</span>
      </>
    ),
    walk: { label: "Four questions walkthrough", empty: "Four stores are waiting for a question.", fit: true, room: "max-sm:min-h-[27rem]" },
    boards: <BoardDeck label="Storage choices boards" boards={[...shapeBoards, productionEntry("storage-choices", "A concert ticket seller: seats, sessions and event pages each in their own store, and a nightly copy for reports.")]} />,
    stage: <StoresStage />,
    // A numbered list shows no numbers under the article's own styles.
    components: { Compare, SizeReport, SizeLoad, BreaksStores, BreaksCopy, ol: (props) => <ol className="mt-4 list-decimal pl-6" {...props} /> },
  };
}
