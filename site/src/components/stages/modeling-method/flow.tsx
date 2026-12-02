// The method as a drawing: eight boxes in order, joined by curved threads. Wide: two staggered rows that turn
// back. Narrow: one column that swings left and right. No two joined ports line up, so no thread is a ruled line.
import { threadPath } from "@/components/proto/thread/geometry";
import { STEPS } from "./steps";
import "./method.css";

type Layout = { width: number; height: number; w: number; h: number; at: (i: number) => [number, number] };
const wide: Layout = { width: 960, height: 328, w: 183, h: 84, at: (i) => [(i < 4 ? i : 7 - i) * 259, (i < 4 ? 0 : 196) + (i % 2) * 48] };
const narrow: Layout = { width: 340, height: 8 * 120 - 44, w: 250, h: 76, at: (i) => [i % 2 ? 90 : 0, i * 120] };

function link(layout: Layout, i: number) {
  const [x1, y1] = layout.at(i);
  const [x2, y2] = layout.at(i + 1);
  const { w, h } = layout;
  // Boxes that overlap in height are one row and join side to side; otherwise bottom to top.
  const axis = Math.abs(y1 - y2) < h ? "x" : "y";
  // The turn sits in one column: its ports move apart so it bends too.
  const apart = x1 === x2 ? 48 : 0;
  const from = axis === "x" ? { x: x1 + (x2 > x1 ? w : 0), y: y1 + h / 2 } : { x: x1 + w / 2 + apart, y: y1 + h };
  const to = axis === "x" ? { x: x2 + (x2 > x1 ? 0 : w), y: y2 + h / 2 } : { x: x2 + w / 2 - apart, y: y2 };
  return threadPath(from, to, axis === "x" ? to.y : to.x, axis);
}

function Drawing({ layout, className }: { layout: Layout; className: string }) {
  const { width, height, w, h } = layout;
  return (
    <div className={`method-flow ${className}`} style={{ maxWidth: width, aspectRatio: `${width} / ${height}` }}>
      <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        {STEPS.slice(1).map((step, i) => <path key={step.name} d={link(layout, i)} />)}
      </svg>
      <ol aria-label="The eight steps in order">
        {STEPS.map((step, i) => {
          const [x, y] = layout.at(i);
          return (
            <li key={step.name} style={{ left: `${x / width * 100}%`, top: `${y / height * 100}%`, width: `${w / width * 100}%`, height: `${h / height * 100}%` }}>
              <strong>{i + 1}. {step.name}</strong>
              <span>{step.output}</span>
              <span className="minutes">{step.minutes} min</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function MethodFlow() {
  return (
    <div data-method-flow>
      <Drawing layout={wide} className="method-wide" />
      <Drawing layout={narrow} className="method-narrow" />
    </div>
  );
}
