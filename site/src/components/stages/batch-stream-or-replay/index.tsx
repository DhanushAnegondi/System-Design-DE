import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { replayBoard } from "./boards";
import { Choices, Failures, FollowUps, Limits, Sizes } from "./data";
import { trace } from "./scenes";
import { ReplayStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Welcome! A wrong discount has run for 30 days, and the fix is to read the old rides again. Watch a second job rebuild them beside the live one.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "A replay beside the live job and the switch walkthrough", empty: "The log has not been checked yet.", fit: true },
    boards: <BoardDeck label="Replay boards" boards={[replayBoard, productionEntry("batch-stream-or-replay", "One topic and raw files feed two versions of a job. Each writes its own table, and one release step moves the serving view.")]} />,
    stage: <ReplayStage />,
    components: { Choices, Limits, Failures, FollowUps, Sizes, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
