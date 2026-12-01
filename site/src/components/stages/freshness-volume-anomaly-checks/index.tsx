import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { productionEntry } from "@/components/preview/production-entry";
import { freshnessBoard } from "./boards";
import { ArrivalDays, BaselineSql, Baselines, EdgeCases, Failures, FollowUps, Lasting, Methods, Naive, Newest, Sizes, Sql, Tables, VolumeDays } from "./data";
import { trace } from "./scenes";
import { WeekStage } from "./stage";

export default function parts(): TopicParts {
  return {
    trace,
    lede: (
      <>
        Welcome! Our bike-share expects each day&apos;s rides by 03:00. Watch six days judged, one of which left no row to check.
        <span className="mt-1 block">Try it: choose Interactive, then press next.</span>
      </>
    ),
    walk: { label: "One week of loads judged day by day walkthrough", empty: "No day has been judged yet.", fit: true },
    boards: <BoardDeck label="Freshness and volume boards" boards={[freshnessBoard, productionEntry("freshness-volume-anomaly-checks", "A job writes the expectations ahead, the load job writes rides and a run row, a checker on its own timer writes verdicts, and an alert reads them.")]} />,
    stage: <WeekStage />,
    components: { ArrivalDays, BaselineSql, Baselines, EdgeCases, Failures, FollowUps, Lasting, Methods, Naive, Newest, Sizes, Sql, Tables, VolumeDays },
  };
}
