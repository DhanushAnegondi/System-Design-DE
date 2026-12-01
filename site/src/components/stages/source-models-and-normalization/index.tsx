import { BoardDeck } from "@/components/boards";
import { Estimate } from "@/components/page/estimate";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { boards } from "./boards";
import { Failures, Load, NameJoin, RenameCost, Renamed, Revenue, Rules, Schema } from "./data";
import { trace } from "./scenes";
import { NormalizationStage } from "./stage";

const slug = "source-models-and-normalization";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_normalization.py", command: "uv run python scripts/capture_normalization.py" },
    lede: "A bike app keeps every ride on one wide sheet. See what breaks, split it, then flatten the part analysts read.",
    walk: { label: "Splitting the ride sheet", empty: "One sheet holds twenty columns.", fit: true },
    boards: <BoardDeck label="Normalization boards" boards={[...boards, productionEntry(slug, "The app writes the split tables; a scheduled job builds the flat copy.")]} />,
    stage: <NormalizationStage />,
    components: { Failures, Load, NameJoin, RenameCost, Renamed, Revenue, Rules, Schema, Size: () => <Estimate topic={slug} /> },
  };
}
