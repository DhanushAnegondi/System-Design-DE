import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { swapBoard } from "./boards";
import { Choices, Failures, FollowUps, Sizes, Steps } from "./data";
import { trace } from "./scenes";
import { BatchStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Welcome! A reader of last night&apos;s data should see one batch, not two. Follow batch b-0129 from files to readers, on a night when every test passes and a night when one fails.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "One batch from files to readers", empty: "No batch has landed yet.", fit: true },
    boards: <BoardDeck label="Batch boards" boards={[swapBoard, productionEntry("batch-elt-warehouse", "The rider app calls the API, which writes rides to PostgreSQL. A nightly export writes files and a manifest to S3, a load task fills raw, dbt builds in a clone, and a publish task swaps it in for the dashboard and the finance job.")]} />,
    stage: <BatchStage />,
    components: { Choices, Failures, FollowUps, Sizes, Steps, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
