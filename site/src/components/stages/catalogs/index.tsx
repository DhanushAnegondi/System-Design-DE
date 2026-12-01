import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { questionsBoard } from "./boards";
import { Catalogs, Failures, FollowUps, Sizes } from "./data";
import { trace } from "./scenes";
import { RaceStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Welcome! A load job and a delete job both want to change our rides table at version 7. Watch which one gets in.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "Two writers on one table version walkthrough", empty: "Neither job has read the table yet.", fit: true },
    boards: <BoardDeck label="Catalog boards" boards={[questionsBoard, productionEntry("catalogs", "Three jobs write files and commit to the catalog. Athena asks the catalog and Lake Formation before it reads, and the analyst reaches only Athena.")]} />,
    stage: <RaceStage />,
    components: { Catalogs, Failures, FollowUps, Sizes, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
