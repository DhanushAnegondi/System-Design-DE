import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { placeBoards } from "./boards";
import { Breaks, Reach, SizeRead, SizeRequests, Survives } from "./data";
import { trace } from "./scenes";
import { ServerStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Choose where each piece of data lives by who must reach it and what it must survive.
        <span className="mt-1 block">Try it: choose Interactive, then press Stop to see what is left.</span>
      </>
    ),
    walk: { label: "Reboot, stop and terminate walkthrough", empty: "Three stores are holding data.", fit: true, room: "max-sm:min-h-[22rem]" },
    boards: <BoardDeck label="Object, block and local storage boards" boards={[...placeBoards, productionEntry("object-block-local-storage", "A bike-share on AWS: the ride database on a volume, files and backups in one bucket, and a nightly job with local scratch disk.")]} />,
    stage: <ServerStage />,
    components: { Reach, Survives, SizeRead, SizeRequests, Breaks },
  };
}
