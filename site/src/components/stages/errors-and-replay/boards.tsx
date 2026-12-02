import type { ReactNode } from "react";
import { Board, CodeBox, HeaderBox, MiniTable, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { SIMULATED } from "@/components/proto/readouts/simulated";
import estimate from "@/generated/estimate/errors-and-replay.json";
import records from "./records.json";
import { BAD, GOOD, NEXT, SLOW, order, planted } from "./scenes";

const width = 288;
const [left, middle, right] = [20, 356, 692];

function panel(
  x: number,
  label: string,
  height: number,
  children: ReactNode,
  nextLabel?: string,
): BoardProps["panels"][number] {
  return {
    id: label, label, x, y: 64, width, height, nextLabel,
    content: <HeaderBox width={width} height={height} title={[label]}>{children}</HeaderBox>,
  };
}

function Lines({ lines, y = 82 }: { lines: readonly string[]; y?: number }) {
  return lines.map((line, i) => <text key={line} x={12} y={y + i * 20}>{line}</text>);
}

const retryRouting = (
  <Board
    title="Retry routing" height={336} footnote={SIMULATED}
    description="Four input offsets reach a transform. The error type raised decides on retry: a RetriableException can be retried, while this example's non-retriable validation error for abc goes straight to the tolerance decision."
    panels={[
      panel(left, "Orders topic", 214, <MiniTable x={12} y={70} widths={[54, 112, 98]}
        headers={["Offset", "Order", "Amount (USD)"]}
        rows={records.orders.map((row) => ({
          cells: [row.offset, row.order_id, row.order_id === BAD ? planted.value : row.amount],
          highlight: row.order_id === BAD,
        }))} />, "Read"),
      panel(middle, "Converter or transform", 236, <>
        <CodeBox x={12} y={68} width={264} payload lines={[`Example: ${BAD} "${planted.value}"`, "Non-retriable validation error", "No retry: check tolerance"]} />
        <CodeBox x={12} y={139} width={264} payload lines={[SLOW, "Service timeout in transform", "RetriableException: retry if enabled"]} />
        <text x={12} y={222}>Error type decides, not the value.</text>
      </>, "Retry"),
      panel(right, "Retry within a budget", 248, <>
        <CodeBox x={12} y={68} width={264} lines={["errors.retry.timeout", "errors.retry.delay.max.ms"]} />
        <Lines y={133} lines={[
          "Retry until success or timeout.",
          "Space attempts up to the delay cap.",
          "At the cap, add jitter.",
          "If retries run out, apply tolerance",
          "for converter or transform errors.",
        ]} />
      </>),
    ]}
    wires={[
      { id: "read", points: [[308, 136], [356, 136]] },
      { id: "retry", points: [[644, 230], [692, 230]] },
    ]}
  />
);

const failedOrder = order(BAD);
const deadLetter = (
  <Board
    title="Fail fast or route to a DLQ" height={336} footnote={SIMULATED}
    description="The same malformed record stops the task under the default tolerance, or is skipped and reported to a configured dead-letter topic."
    panels={[
      panel(left, "Default: fail fast", 192, <>
        <CodeBox x={12} y={68} width={264} lines={["errors.tolerance=none"]} />
        <Lines y={118} lines={[
          `${GOOD} reaches the sink.`,
          `${BAD} fails the task.`,
          `${SLOW} and ${NEXT} wait.`,
        ]} />
      </>),
      panel(middle, "Skip and report", 192, <>
        <CodeBox x={12} y={68} width={264} lines={["errors.tolerance=all", "errors.deadletterqueue.topic.name"]} />
        <Lines y={132} lines={[
          `Report ${BAD} to the named topic.`,
          `${SLOW} and ${NEXT}`,
          "can continue to the sink.",
        ]} />
      </>, "Report"),
      panel(right, "Dead-letter record", 248, <>
        <CodeBox x={12} y={68} width={264} payload lines={[
          `order_id: "${BAD}"`, `amount: "${planted.value}"`,
        ]} />
        <Lines y={134} lines={["Enable context headers to add keys", "with prefix __connect.errors."]} />
        <CodeBox x={12} y={166} width={264} lines={["errors.deadletterqueue.", "  context.headers.enable = true", "(one setting, wrapped)"]} />
      </>),
    ]}
    wires={[{ id: "report", points: [[644, 144], [692, 144]] }]}
  />
);

const replay = (
  <Board
    title="Out-of-order replay and upsert" height={336} footnote={SIMULATED}
    description="The repaired order arrives after the later offsets. An idempotent, version-guarded write can insert a missing order and ignore a repeat."
    panels={[
      panel(left, "Before and after replay", 248, <>
        <Lines y={74} lines={[`Fix ${BAD} and send it again.`]} />
        <MiniTable x={12} y={88} widths={[122, 142]} headers={["Sink before", "Sink after"]}
          rows={[GOOD, SLOW, NEXT].map((id) => ({ cells: [id, id] })).concat({
            cells: ["missing", `${BAD} / ${failedOrder.amount}`],
          })} />
        <Lines y={228} lines={["The repair arrives after later offsets."]} />
      </>, "Upsert"),
      panel(middle, "Guard the current row", 248, <Lines lines={[
        "Atomic upsert keyed by order_id.",
        "No row yet? Insert.",
        "Newer source version? Update.",
        "Older version? Keep the current row.",
        "Same version and payload? No-op.",
        "Same version, different payload?",
        "Flag the conflict.",
      ]} />, "Check"),
      panel(right, "Check for duplicate keys", 204, <>
        <CodeBox x={12} y={68} width={264} lines={[
          "SELECT order_id, COUNT(*)", "FROM orders", "GROUP BY order_id", "HAVING COUNT(*) > 1;",
        ]} />
        <Lines y={165} lines={["Expect no rows.", "Check missing and stale rows too."]} />
      </>),
    ]}
    wires={[
      { id: "upsert", points: [[308, 145], [356, 145]] },
      { id: "check", points: [[644, 145], [692, 145]] },
    ]}
  />
);

const daily = estimate.estimates.find(({ id }) => id === "dead_per_day")!;
const storage = estimate.estimates.find(({ id }) => id === "dlq_bytes")!;
const waiting = estimate.estimates.find(({ id }) => id === "waiting_orders")!;
const number = (value: number) => value.toLocaleString("en-US");

const sizing = (
  <Board
    title="DLQ sizing, retry lag and Airflow" height={320}
    description="Planning estimates for dead-letter volume, storage and retry lag, with a comparison between Connect record processing and Airflow task retries."
    panels={[
      panel(180, "Planning estimates", 220, <>
        <Lines lines={[
          `${number(daily.value)} dead letters per day`,
          `${number(daily.inputs.orders_per_day!)} orders/day × ${daily.inputs.bad_fraction! * 100}% malformed`,
          `${storage.value / 1_000_000} MB for ${storage.inputs.retention_days} days (one copy)`,
          `Daily volume × ${number(storage.inputs.record_bytes!)} B × ${storage.inputs.retention_days} days`,
          `${number(waiting.value)} orders can wait`,
          `${waiting.inputs.peak_orders_per_second} orders/s × ${waiting.inputs.retry_window_seconds} s retry window`,
        ]} />
      </>),
      panel(532, "Retry and recovery", 232, <MiniTable x={12} y={64} widths={[132, 132]}
        headers={["Kafka Connect", "Airflow"]}
        rowHeight={44}
        rows={[
          { cells: [["Retry eligible", "record errors"], ["Retries left?", "up_for_retry"]] },
          { cells: [["Tolerance may skip", "a failed record"], ["AirflowFailException", "skips retries"]] },
          { cells: [["Fix and replay via", "your own DLQ job"], ["Clear task to rerun", "Backfill past dates"]] },
        ]} />),
    ]}
  />
);

export const errorBoards: BoardDeckProps["boards"] = [
  { id: "retry", label: "Retry routing", caption: "With retries enabled, Connect goes by the error type raised, not the value. This example's transform raises a non-retriable validation error for abc, so it goes straight to the rule that decides whether to skip it or stop.", content: retryRouting },
  { id: "dlq", label: "Fail fast or DLQ", caption: "With a dead-letter queue configured, the task can set aside a malformed record and continue.", content: deadLetter },
  { id: "replay", label: "Replay and upsert", caption: "Checking the version number protects the latest value when repaired records arrive late or are replayed twice.", content: replay },
  { id: "sizing", label: "Sizing and Airflow", caption: "Estimate daily dead letters, retained storage and how many orders can wait during a retry window.", content: sizing },
];
