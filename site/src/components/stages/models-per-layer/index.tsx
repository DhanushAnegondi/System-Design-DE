import { BoardDeck } from "@/components/boards";
import { Estimate } from "@/components/page/estimate";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { boards } from "./boards";
import { Gold, Messages, Silver } from "./data";
import { trace } from "./scenes";
import { LayersStage } from "./stage";

const slug = "models-per-layer";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_m6.py", command: "uv run python scripts/capture_m6.py" },
    lede: "The same rides feed gives two different revenue figures. See which model goes in bronze, silver and gold so that only one of them reaches finance.",
    walk: { label: "Placing six messages", empty: "No message has arrived yet.", fit: true },
    boards: <BoardDeck label="Layer boards" boards={[...boards, productionEntry(slug, "Each arrow is a job that writes the next store.")]} />,
    stage: <LayersStage />,
    components: { Gold, Messages, Silver, Size: () => <Estimate topic={slug} /> },
  };
}
