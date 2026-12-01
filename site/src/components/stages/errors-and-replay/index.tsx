import { BoardDeck } from "@/components/boards";
import { Estimate } from "@/components/page/estimate";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { errorBoards } from "./boards";
import { ErrorsStage } from "./stage";
import { trace } from "./scenes";

const slug = "errors-and-replay";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/estimate.py", command: `python scripts/estimate.py --topic ${slug}` },
    lede: "See what happens to one bad record and one passing failure, then replay without a duplicate.",
    walk: { label: "Errors and replay walkthrough", empty: "Four orders wait in a topic.", fit: true },
    boards: <BoardDeck label="Errors and replay boards" boards={[...errorBoards, productionEntry("errors-and-replay", "A sink with a dead letter topic and a replay job you write.")]} />,
    stage: <ErrorsStage />,
    components: { Sizing: () => <Estimate topic={slug} /> },
  };
}
