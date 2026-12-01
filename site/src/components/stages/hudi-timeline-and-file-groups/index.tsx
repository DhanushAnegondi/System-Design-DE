import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { typeBoards } from "./boards";
import { Cost, Failures, FollowUps, Retention, Types } from "./data";
import { trace } from "./scenes";
import { FileGroupStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "See what a table does when a few records change: rewrite the file now, or note the change and merge it later.",
    walk: { label: "One file group walkthrough", empty: "One file group, nothing written yet.", fit: true },
    boards: <BoardDeck label="Hudi table boards" boards={[...typeBoards, productionEntry("hudi-timeline-and-file-groups", "One job writes ride changes, and a second one tidies the table.")]} />,
    stage: <FileGroupStage />,
    components: { Cost, Failures, FollowUps, Retention, Types, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
