import type { ReactNode } from "react";
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { bronze, computed, PLACES, six } from "./scenes";
import { SIMULATED } from "@/components/proto/readouts/simulated";


type Panel = BoardProps["panels"][number];

function panel(x: number, width: number, label: string, lines: readonly string[], nextLabel?: string): Panel {
  return {
    id: label, label, x, y: 64, width, height: 214, nextLabel,
    content: (
      <HeaderBox width={width} height={214} title={[label]}>
        {lines.map((line, i): ReactNode => <text key={line} x={12} y={86 + i * 20}>{line}</text>)}
      </HeaderBox>
    ),
  };
}

const totals = (
  <Board
    title="Six messages, two totals" height={336} footnote={SIMULATED}
    description="Adding every readable fare gives a larger figure than keeping one row per ride."
    panels={[
      panel(180, 288, "Add every readable fare", [`total ${computed.bronze_sum_of_readable_fares}`, "r1 counted three times"]),
      panel(532, 288, "One row per readable ride", [`total ${six.total}`, "r2 waits in quarantine"]),
    ]}
  />
);

// Two rows of lines: the message ids of each place.
const places = (
  <Board
    title="Every message ends in one place" height={336} footnote={SIMULATED}
    description="Bronze messages are placed in silver, quarantine, exact repeat, replaced or held."
    panels={[
      panel(20, 288, "Bronze", [`${bronze.length} messages`, bronze.map((m) => m.message).join(" ")], "read"),
      panel(356, 288, "Silver job", ["reads the types", "drops exact repeats", "keeps the top version", "holds a tie"], "place"),
      panel(692, 288, "Five places", PLACES.map((p) => `${p.label}: ${p.ids(six).join(" ") || "none"}`)),
    ]}
    wires={[
      { id: "read", points: [[308, 170], [356, 170]], label: { text: "read", at: [332, 162] } },
      { id: "place", points: [[644, 170], [692, 170]], label: { text: "place", at: [668, 162] } },
    ]}
  />
);

const layers = (
  <Board
    title="Three layers, three models" height={336} footnote={SIMULATED}
    description="Bronze keeps messages, silver keeps one checked row per ride, gold keeps facts, dimensions and totals."
    panels={[
      panel(20, 288, "Bronze", ["one row per message", "fare kept as text", "appended over time"], "check"),
      panel(356, 288, "Silver", ["one row per ride", "types cast", "stations joined"], "model"),
      panel(692, 288, "Gold", ["ride fact", "station and rider", "daily revenue"]),
    ]}
    wires={[
      { id: "check", points: [[308, 170], [356, 170]], label: { text: "check", at: [332, 162] } },
      { id: "model", points: [[644, 170], [692, 170]], label: { text: "model", at: [668, 162] } },
    ]}
  />
);

export const boards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  { id: "totals", label: "Two totals", caption: "The difference is a repeated message and a fare that was later corrected.", content: totals },
  { id: "places", label: "Five places", caption: "Nothing disappears: each message can be found again.", content: places },
  { id: "layers", label: "Three layers", caption: "Each layer answers what one row means.", content: layers },
];
