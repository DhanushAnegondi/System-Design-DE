import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { sceneTrace } from "../iceberg-partition-evolution/scenes";
import { MethodFlow } from "./flow";
import { MethodStage } from "./stage";
import { STEPS } from "./steps";
import { Queries, Schema } from "./tools";

const slug = "modeling-method";
const empty = "Nothing is written down.";

export default function parts(): TopicParts {
  const frame = (id: string, title: string, text: string) => ({ id, title, text, zones: [], at: {} });
  // The player steps a trace; here it holds only the eight titles and checks.
  const trace = sceneTrace({
    id: slug, name: "The modeling method", note: "", items: [],
    frames: [
      frame("s0", "", empty),
      ...STEPS.map((s, i) => frame(`s${i + 1}`, `${i + 1}. ${s.name}: ${s.question}`, `Check: ${s.check}`)),
    ],
  });

  return {
    trace: { ...trace, phases: [{ id: "layout", label: "Eight steps" }] },
    derived: { script: "scripts/capture_modeling.py", command: "uv run python scripts/capture_modeling.py" },
    lede: "Turn a business you have never seen into tables you can defend, in eight steps and 45 minutes.",
    walk: { label: "The eight steps on bike-share", empty, fit: true, room: "max-sm:min-h-140" },
    stage: <MethodStage />,
    boards: (
      <BoardDeck
        label="Method boards"
        boards={[
          { id: "method", label: "The eight steps", caption: "Do them in order, because each one limits the next.", content: <MethodFlow /> },
          productionEntry(slug, "Where a model like this is built and served."),
        ]}
      />
    ),
    components: {
      Schema,
      Queries,
    },
  };
}
