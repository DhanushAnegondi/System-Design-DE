import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { questionBoards } from "./boards";
import { Assumed, Budget, FollowUps, HundredTimes, PracticeAnswer, Volume } from "./data";
import { trace } from "./scenes";
import { QuestionStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Ask what changes the design and answer a challenge. Try it: choose Interactive, press Next and flip an answer.",
    walk: { label: "The six questions walkthrough", empty: "Nothing is asked yet, so every box is open.", fit: true },
    boards: <BoardDeck label="Question boards" boards={[...questionBoards, productionEntry("clarifying-questions-and-pushback", "Sales are loaded into one table for managers, and a second path checks each till's day total.")]} />,
    stage: <QuestionStage />,
    components: { Assumed, Budget, FollowUps, HundredTimes, PracticeAnswer, Volume, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
