import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { namesBoard } from "./boards";
import { Choose, Compare, Failures, FollowUps, Sizing, Trap } from "./data";
import { trace } from "./scenes";
import { ReaderStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Choose between Iceberg, Delta Lake and Hudi by naming the one requirement that decides.",
    walk: { label: "One hourly reader walkthrough", empty: "A billing job has not read the table yet.", fit: true },
    boards: <BoardDeck label="Table format boards" boards={[namesBoard, productionEntry("table-formats-compared", "One job writes ride changes, and billing reads them every hour.")]} />,
    stage: <ReaderStage />,
    components: { Choose, Compare, Failures, FollowUps, Sizing, Trap, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
