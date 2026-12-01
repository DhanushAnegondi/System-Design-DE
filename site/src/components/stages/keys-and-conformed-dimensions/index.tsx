import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { keyBoards } from "./boards";
import { BusMatrix, Clash, DrillAcross, DrillSql, Early, Estimate, KeyMapSql, Lookups, MapInsertSql, Mrr, Reruns, Review, Roles, Versions, VersionSql, WrongJoin } from "./data";
import { trace } from "./scenes";
import { KeyStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_saas.py", command: "uv run python scripts/capture_saas.py" },
    lede: "Two systems name the same customer differently, so the warehouse needs keys of its own.",
    walk: { label: "One account through the loads", empty: "Both tables are empty.", fit: true },
    boards: <BoardDeck label="Keys and dimensions boards" boards={[...keyBoards, productionEntry("keys-and-conformed-dimensions", "Two jobs write the model, and each batch is one transaction in the run on this page.")]} />,
    stage: <KeyStage />,
    components: { BusMatrix, Clash, DrillAcross, DrillSql, Early, Estimate, KeyMapSql, Lookups, MapInsertSql, Mrr, Reruns, Review, Roles, Versions, VersionSql, WrongJoin },
  };
}
