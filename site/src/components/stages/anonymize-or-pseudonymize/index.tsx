import type { ComponentProps } from "react";
import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { releaseBoards } from "./boards";
import { BlockedCheck, CellSizes, ConvertRows, ErasureAndLoad, ExpandBlockList, ManyTrips, MappingQuery, MixedVersions, ReleaseQuery, SchemaSql, TokenQuery, ZoneCells } from "./data";
import { trace } from "./scenes";
import { ReleaseStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Choose whether a person can be found again: keep a way back, or remove it and check what is left.",
    walk: { label: "One rider's row walkthrough", empty: "One rider's row is ready.", fit: true },
    boards: <BoardDeck label="Privacy boards" boards={[...releaseBoards, productionEntry("anonymize-or-pseudonymize", "From the account database to a released report, with the loader, the erasure path and the checks.")]} />,
    stage: <ReleaseStage />,
    // The article styles bullets only; this page's ordered steps need their numbers.
    components: { BlockedCheck, CellSizes, ConvertRows, ErasureAndLoad, ExpandBlockList, ManyTrips, MappingQuery, MixedVersions, ReleaseQuery, SchemaSql, TokenQuery, ZoneCells, ol: (props: ComponentProps<"ol">) => <ol {...props} className="mt-4 list-decimal pl-6" /> },
  };
}
