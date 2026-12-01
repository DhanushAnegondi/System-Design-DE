import type { ReactNode } from "react";
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { capture, ids } from "./scenes";

const width = 288;
const [left, middle, right] = [20, 356, 692];
const { s2, s3, s7 } = capture;

function panel(x: number, label: string, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  const content: ReactNode = (
    <HeaderBox width={width} height={168} title={[label]}>
      {lines.map((line, i) => <text key={line} x={12} y={80 + i * 22}>{line}</text>)}
    </HeaderBox>
  );
  return { id: label, label, x, y: 64, width, height: 168, nextLabel, content };
}

const thread = [
  { id: "first", points: [[308, 148], [356, 148]] },
  { id: "second", points: [[644, 148], [692, 148]] },
] as const;

const copied = ids(s2.full.copy).join(", ");
const full = (
  <Board
    title="A full load replaces the copy" height={280}
    description="The load job reads every source ride, then deletes and inserts the copy in one transaction, so the deleted ride r01 leaves the copy."
    panels={[
      panel(left, "Source rides", [copied, "r01 was deleted"], "Read all"),
      panel(middle, "Full load job", [`${s2.full.extracted} rows read`, "delete, then insert", "one commit"], "Replace"),
      panel(right, "Ride copy", [copied, "r01 is gone"]),
    ]}
    wires={thread}
  />
);

const found = (run: { read: (string | number)[][] }) => (ids(run.read).includes("r05") ? "r05 inserted" : "r05 missed");
const late = (
  <Board
    title="A ride that commits late" height={280}
    description="r05 is stamped 10:03 but commits after the watermark has reached 10:04. Only a read that starts earlier finds it."
    panels={[
      panel(left, "While r05 is open", [`reads after ${s3.while_open.since}`, "r06 in, r05 not there", `mark ${s3.while_open.watermark_after}`]),
      panel(middle, "No overlap", [`reads after ${s3.without_overlap.since}`, `${s3.without_overlap.read.length} rows read`, found(s3.without_overlap)]),
      panel(right, "10 minute overlap", [`reads after ${s3.with_overlap.since}`, `${s3.with_overlap.read.length} rows read`, found(s3.with_overlap)]),
    ]}
    // Three states to compare; the second and third are two choices for the same run.
    wires={[]}
  />
);

const crash = (
  <Board
    title="Rows and watermark commit together" height={280}
    description="The loader's session was closed before commit. The row and the watermark both stayed as they were, and the next run read again."
    panels={[
      panel(left, "Inside the run", [`r04 ${s7.inside.r04}, mark ${s7.inside.watermark}`, "not committed"], "Close"),
      panel(middle, "After the crash", [`r04 ${s7.after_crash.r04}, mark ${s7.after_crash.watermark}`, "nothing changed"], "Rerun"),
      panel(right, "Next run", [`r04 ${s7.rerun.outcomes.r04}`, `mark ${s7.rerun.watermark_after}`]),
    ]}
    wires={thread}
  />
);

export const loadBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  { id: "full", label: "Full load", caption: "Simple and complete: the copy becomes what was read.", content: full },
  { id: "late", label: "Late write", caption: "A ride can be stamped well before others can see it.", content: late },
  { id: "crash", label: "Crash before commit", caption: "The watermark cannot move without its rows.", content: crash },
];
