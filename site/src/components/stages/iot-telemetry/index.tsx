import { BoardDeck } from "@/components/boards/deck";
import { BoardView } from "@/components/boards/view";
import type { PageParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { pathBoards } from "./boards";
import { Kept, LoadFaults, OutageReplay, Rates, SensorFaults, Tables, TenTimes } from "./data";
import { HourStage } from "./stage";

export default function parts(): PageParts {
  return {
    top: (
      <div data-wide className="mt-3 min-w-0 [&>div>:first-child]:mx-auto [&>div>:first-child]:w-fit">
        {/* First screen: the one thing to try and what it shows. A question page has no lede of its own. */}
        <p className="mb-2 text-center text-body">Try it: choose Interactive and press Next twice to watch a resend count once.</p>
        <BoardView
          staticView={
            <div className="mx-auto max-w-[1032px]">
              <BoardDeck label="IoT telemetry boards" boards={[...pathBoards, productionEntry("iot-telemetry", "Sensors, a safe intake, one reader for alerts and one for history, then the screens staff use.")]} />
            </div>
          }
          interactiveView={<HourStage />}
        />
      </div>
    ),
    // A numbered list shows no numbers under the article's own styles.
    components: { Rates, Kept, TenTimes, OutageReplay, Tables, LoadFaults, SensorFaults, ol: (props) => <ol className="mt-4 list-decimal pl-6" {...props} /> },
  };
}
