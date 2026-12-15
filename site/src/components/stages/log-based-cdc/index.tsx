import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { cdcBoards } from "./boards";
import { Batches, Card, Cases, Compare, Identity, PgCard, Quiet, Sizing, Stall } from "./data";
import { trace } from "./scenes";
import { CdcStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Follow a row change from the PostgreSQL WAL through a replication slot and pgoutput into a merged table, and keep it right through restarts, stalls and schema changes.",
    walk: { label: "Five orders from the WAL to a merged table walkthrough", empty: "Three orders wait in PostgreSQL. No slot exists yet.", fit: true },
    boards: <BoardDeck label="Log-based CDC boards" boards={[...cdcBoards, productionEntry("log-based-cdc", "PostgreSQL writes every change to its WAL; a consumer decodes it through a slot into a change log, a merge applies each key's newest commit, and a check watches the slot.")]} />,
    stage: <CdcStage />,
    components: { Batches, Card, Cases, Compare, Identity, PgCard, Quiet, Sizing, Stall, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
