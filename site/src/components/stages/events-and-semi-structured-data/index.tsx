import { BoardDeck } from "@/components/boards";
import { Estimate } from "@/components/page/estimate";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { boards } from "./boards";
import { CastError, Crash, FridgeTwo, Generated, JsonTypes, Latest, Message, NullMissing, Outcomes, PracticeRows, Reparse, TwoGrains } from "./data";
import { Picker } from "./picker";
import { trace } from "./scenes";
import { EventsStage } from "./stage";

const slug = "events-and-semi-structured-data";

export default function parts(): TopicParts {
  return {
    trace,
    derived: { script: "scripts/capture_events.py", command: "uv run python scripts/capture_events.py" },
    lede: "Fridges in a grocery send small JSON messages. See what to keep as text, what to turn into tables, and what to hold back.",
    walk: { label: "Nine delivery walkthrough", empty: "No delivery has arrived yet.", fit: true },
    boards: <BoardDeck label="Event boards" boards={[...boards, productionEntry(slug, "The raw text is stored first, and tables are built from it.")]} />,
    stage: <EventsStage />,
    components: { CastError, Crash, FridgeTwo, Generated, JsonTypes, Latest, Message, NullMissing, Outcomes, Picker, PracticeRows, Reparse, TwoGrains, Size: () => <Estimate topic={slug} /> },
  };
}
