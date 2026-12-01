import { BoardDeck } from "@/components/boards";
import { Estimate } from "@/components/page/estimate";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { boards } from "./boards";
import { Correction, History, Rewrite, Sizes } from "./data";
import { Layouts, Seats } from "./picker";
import { trace } from "./scenes";
import { ShapesStage } from "./stage";

const slug = "star-snowflake-obt-vault";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_shapes.py", command: "uv run python scripts/capture_shapes.py" },
    lede: "Finance wants invoiced euros by region. See three ways to lay out the same invoices, and what each one costs to change.",
    walk: { label: "Correcting one region", empty: "No layout is corrected yet.", fit: true },
    boards: <BoardDeck label="Table shape boards" boards={[...boards, productionEntry(slug, "Each change is written once in the star. The wide table is a copy built from it.")]} />,
    stage: <ShapesStage />,
    components: { Correction, History, Layouts, Rewrite, Seats, Sizes, Size: () => <Estimate topic={slug} /> },
  };
}
