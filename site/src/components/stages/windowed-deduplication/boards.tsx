import type { ReactNode } from "react";
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { capture, log, verdict, withOutcome } from "./scenes";

const width = 288;
const [left, middle, right] = [20, 356, 692];

function panel(x: number, label: string, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  const content: ReactNode = (
    <HeaderBox width={width} height={168} title={[label]}>
      {lines.map((line, i) => <text key={line} x={12} y={80 + i * 22}>{line}</text>)}
    </HeaderBox>
  );
  return { id: label, label, x, y: 64, width, height: 168, nextLabel, content };
}

const wires = [
  { id: "first", points: [[308, 148], [356, 148]] },
  { id: "second", points: [[644, 148], [692, 148]] },
] as const;

const rule = (
  <Board
    title="One record, one outcome" height={280}
    description="The consumer looks the event ID up among the remembered ones and gives the record one of three outcomes."
    panels={[
      panel(left, "Record arrives", ["event ID", "content of the reading", "received time"], "Look up"),
      panel(middle, "Seen within window?", ["no stored ID: new", "longer ago than window: new", "within the window: a copy"], "Decide"),
      panel(right, "Outcome", ["accepted: new, stored", "repeat: same content", "conflict: other content", "A copy changes no stored time."]),
    ]}
    wires={wires}
  />
);

// "15 min", out of "accepted: 15 min after 10:00, past the window".
const apart = verdict("10", 6).split(": ")[1].split(" after")[0];
const lost = capture.memory_restart.outcomes;
const lostOnly = withOutcome(lost, "accepted").filter((o) => !withOutcome(capture.windows["10"].outcomes, "accepted").includes(o));

const slips = (
  <Board
    title="Three ways a copy gets in" height={280}
    description="With a 10 minute window, a late copy, a new ID and lost memory each let a copy through."
    panels={[
      panel(left, "Too late", [`offset 6: ${log[6].event_id} again`, `${apart} after the first`, "accepted"]),
      panel(middle, "A new ID", [`offset 7: ${log[7].event_id}`, `same reading as ${log[1].event_id}`, "new ID, so accepted"]),
      panel(right, "IDs lost", ["memory, restart after 3", `also accepted: ${lostOnly.join(" and ")}`, "5 held a changed value"]),
    ]}
    // Three separate cases, not a sequence: no thread between them.
    wires={[]}
  />
);

const { crash } = capture;

const transaction = (
  <Board
    title="All four writes, or none" height={280}
    description="The consumer writes the ID, the reading, the outcome and the next offset in one transaction; a crash before commit leaves none."
    panels={[
      panel(left, "Consumer", ["reads offset 3", "checks outcome for it", "then judges the record"], "Write"),
      panel(middle, "One transaction", ["seen: ID and first time", "readings: if accepted", "outcome: for every record", "position: next offset"], "Crash"),
      panel(right, "Killed before commit", ["nothing for offset 3", `stored: next offset ${crash.other_session.next_offset}`, `restart reads ${crash.restart_from} again`]),
    ]}
    wires={wires}
  />
);

export const dedupBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  { id: "rule", label: "The rule", caption: "A copy is the same ID again, no later than the window after the first.", content: rule },
  { id: "slips", label: "What slips past", caption: "A window catches only what it still remembers, under the same name.", content: slips },
  { id: "transaction", label: "One transaction", caption: "The remembered IDs and the output commit together, or not at all.", content: transaction },
];
