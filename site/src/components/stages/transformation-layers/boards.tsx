// The four steps in one drawing: what goes in, what each step sets aside, what comes out.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { accepted, passed, raw, rejected, repeats, totals } from "./scenes";

const width = 206;
const xs = [20, 270, 520, 770];

function panel(id: string, x: number, label: string, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  return {
    id, label, x, y: 64, width, height: 111, nextLabel,
    content: (
      <HeaderBox width={width} height={111} title={[label]}>
        {lines.map((line, i) => <text key={line} x={12} y={78 + i * 21}>{line}</text>)}
      </HeaderBox>
    ),
  };
}

const steps = (
  <Board
    title="Four steps, four checks" height={223}
    description={`${raw} raw rows are validated, cleaned, joined and added up into ${totals.length} station totals.`}
    panels={[
      panel("validate", xs[0], "1. Validate", [`${rejected} of ${raw} rejected`, `${passed} passed`], `${passed} rows`),
      panel("clean", xs[1], "2. Clean", [`${repeats} repeat removed`, `${accepted} accepted`], `${accepted} rows`),
      panel("join", xs[2], "3. Join", ["adds station name", "same money"], `${accepted} rows`),
      panel("aggregate", xs[3], "4. Aggregate", [`${totals.length} station totals`, "add back up"]),
    ]}
    wires={xs.slice(0, 3).map((x, i) => ({ id: `w${i}`, points: [[x + width, 120], [xs[i + 1], 120]] }))}
  />
);

export const stepsBoard: BoardDeckProps["boards"][number] = {
  id: "steps", label: "Four steps", caption: "Each step hands its rows to the next, after setting some aside or checking a sum.", content: steps,
};
