// The three states and the four moves between them. Our numbers; the shape is the pattern's.
import { Board, HeaderBox, type BoardDeckProps } from "@/components/boards";
import { capture } from "./scenes";

const { threshold, open_for, close_after } = capture.rules;
const width = 288;
const height = 130;

const box = (title: string, lines: readonly string[], boxHeight = height) => (
  <HeaderBox width={width} height={boxHeight} title={[title]}>
    {lines.map((line, i) => <text key={line} x={width / 2} y={80 + i * 22} textAnchor="middle">{line}</text>)}
  </HeaderBox>
);

const back = ["a trial fails: open again", `${close_after} trials succeed: closed`];
const trial = ["a few trial calls", "go through"];

const states = (
  <Board
    title="Three states, four moves" height={440}
    description={`Closed opens after ${threshold} failures in a row. Open turns half-open after ${open_for} seconds. Half-open goes back to open if a trial fails, and to closed after ${close_after} trials succeed.`}
    panels={[
      { id: "closed", label: "Closed", x: 20, y: 74, width, height, nextLabel: `${threshold} failures in a row`, content: box("Closed", ["calls go through", "failures are counted"]) },
      { id: "open", label: "Open", x: 692, y: 74, width, height, nextLabel: `${open_for} s have passed`, content: box("Open", ["calls are refused", "nothing is sent"]) },
      {
        id: "half", label: "Half-open", x: 356, y: 276, width, height, content: box("Half-open", trial),
        // The stacked view has no return arrows, so the two ways out are written in the box.
        phone: { width, height: 176, content: box("Half-open", [...trial, ...back], 176) },
      },
    ]}
    wires={[
      { id: "trip", points: [[308, 139], [692, 139]], label: { text: `${threshold} failures in a row`, at: [500, 133] } },
      { id: "wait", points: [[780, 204], [644, 320]], via: [780, 320], label: { text: `${open_for} s have passed`, at: [750, 290], anchor: "end" } },
      { id: "again", points: [[644, 360], [890, 204]], via: [890, 360], label: { text: "a trial fails", at: [848, 340], anchor: "start" } },
      { id: "shut", points: [[356, 360], [164, 204]], via: [164, 360], label: { text: `${close_after} trials succeed`, at: [194, 340], anchor: "end" } },
    ]}
  />
);

export const stateBoard: BoardDeckProps["boards"][number] = {
  id: "states", label: "Three states", caption: `The breaker is always in one of three states, and ${threshold} failures, ${open_for} s and ${close_after} trials are this example's settings.`, content: states,
};
