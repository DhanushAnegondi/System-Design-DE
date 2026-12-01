import type { ReactNode } from "react";
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { capture, total } from "./scenes";

const width = 288;
const [left, middle, right] = [20, 356, 692];
const { steps, marker } = capture;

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

const clock = (
  <Board
    title="Start at a fixed time" height={280}
    description="The clock fires while the second file is half written, and the job bills only what is there, with no error."
    panels={[
      panel(left, "Folder", ["part-1.csv", "part-2.csv, half"], "Clock fires"),
      panel(middle, "Job on a timer", ["reads what is there", "no error"], "Bills"),
      panel(right, "Night's bill", [`${steps[2].fixed_time} of ${total} rows`, "looks finished"]),
    ]}
    wires={thread}
  />
);

const any = (
  <Board
    title="Start on any file" height={280}
    description="A watch on the folder is satisfied by the first file, so the job starts with one file of three."
    panels={[
      panel(left, "Folder", ["part-1.csv", "two files to come"], "File seen"),
      panel(middle, "Folder watch", ["any file inside", "is enough"], "Starts"),
      panel(right, "Night's bill", [`${steps[1].any_file} of ${total} rows`, "too early"]),
    ]}
    wires={thread}
  />
);

const last = (
  <Board
    title="Marker written last" height={280}
    description="The writer writes the data files first and the marker last; the job checks every listed file before it starts."
    panels={[
      panel(left, "Folder", [`${marker.files.length} data files`, "then _READY.json"], "Marker seen"),
      panel(middle, "Check", ["row count per file", "SHA-256 per file"], "All match"),
      panel(right, "Night's bill", [`${total} rows`, "the whole batch"]),
    ]}
    wires={thread}
  />
);

export const markerBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  { id: "clock", label: "Fixed time", caption: "The clock does not know whether the files have arrived.", content: clock },
  { id: "any", label: "Any file", caption: "One file is a poor sign that the batch is complete.", content: any },
  { id: "marker", label: "Marker last", caption: "The writer says when it is done, and the reader checks.", content: last },
];
