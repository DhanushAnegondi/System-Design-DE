import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { joinsBoard } from "./boards";
import { Failures, FollowUps, JoinTable, Sizes, WindowShapes } from "./data";
import { trace } from "./scenes";
import { JoinStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Welcome! Four bike rides, and one simple question about each: was it paid in time? Along the way you will learn how to choose a window, and how long a job has to remember.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "Four rides, three joins walkthrough", empty: "Four rides and their payments. No join chosen yet.", fit: true },
    boards: <BoardDeck label="Window and join boards" boards={[joinsBoard, productionEntry("windows-and-stream-joins", "A stream job matches rides to payments as they arrive, and a nightly job decides which rides were really paid.")]} />,
    stage: <JoinStage />,
    components: { Failures, FollowUps, JoinTable, Sizes, WindowShapes },
  };
}
