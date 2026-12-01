import { BoardDeck } from "@/components/boards";
import { Estimate } from "@/components/page/estimate";
import type { TopicParts } from "@/components/page/topic-page";
import { ProductionBoard } from "@/components/preview/production-board";
import { productionEntry } from "@/components/preview/production-entry";
import { streams } from "@/content/arch/dimension-history";
import { boards } from "./boards";
import { StreamAnswer, StreamFailure, StreamRefusals, StreamRuns, StreamSql } from "./streams";
import {
  Answer, Boundary, capture, Choices, Crash, day, Depot, Guards, Layouts, LoadSql, Lock, LockSql, Matches, MatchSql,
  Refusals, Regroup, Reruns, Totals,
} from "./data";
import { trace } from "./scenes";
import { HistoryStage, type Move } from "./stage";

const slug = "dimension-history";
// The practice's ride start times (scripts/capture_scd.py); the zone of each is the captured lookup.
const STARTS = ["07-08 09:00", "07-09 23:59:59", "07-10 00:00:00", "07-12 09:00", "07-21 09:00"];

export default function parts(): TopicParts {
  const move: Move = {
    movedOn: day(capture.practice.rows[1][0] as string),
    rides: capture.practice.rides.map(([, zone], i) => [STARTS[i], String(zone)]),
  };
  return {
    trace,
    derived: { script: "scripts/capture_scd.py", command: "uv run python scripts/capture_scd.py" },
    lede: "A bike station moves to another zone. Decide what last month's report should say, then load the change so a rerun does no harm.",
    walk: { label: "A station moves zone", empty: "Station S1 has one version, in Harbor.", fit: true },
    boards: <BoardDeck label="Dimension history boards" boards={[...boards, { id: "streams", label: "Streams and tasks", caption: "A stream and a task in place of the batch load, with the app and the report around them.", content: <ProductionBoard topic={streams} /> }, productionEntry(slug, "The dimension load finishes before the ride load starts.")]} />,
    stage: <HistoryStage move={move} />,
    components: { Answer, Boundary, Choices, Crash, Depot, Guards, Layouts, LoadSql, Lock, LockSql, Matches, MatchSql, Refusals, Regroup, Reruns, StreamAnswer, StreamFailure, StreamRefusals, StreamRuns, StreamSql, Totals, Size: () => <Estimate topic={slug} /> },
  };
}
