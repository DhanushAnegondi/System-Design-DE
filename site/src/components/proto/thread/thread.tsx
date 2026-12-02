"use client";

// Thread connector with flowing items (docs/plan/12-visual-kit.md section 2). A <ThreadStage> is the SVG and owns
// the one clock; <Thread> joins two ports and bends to a new one; <FlowItem> travels its thread once.
// A stage that jumps (next, back, reset, seek) removes its items and sets `snap` on its threads.
import { createContext, type ReactNode, type RefObject, type SVGProps, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { reducedMotion } from "@/lib/motion";
import { createClock, type StageClock } from "./clock";
import { type Axis, itemProgress, type Point, replug, threadPath, TIMING } from "./geometry";

const Stage = createContext<{ clock: StageClock; axis: Axis; layer: SVGGElement | null } | null>(null);
const Path = createContext<RefObject<SVGPathElement | null> | null>(null);

function useStage() {
  const stage = useContext(Stage);
  if (!stage) throw new Error("Thread parts need a <ThreadStage>");
  return stage;
}

/** For a stage's own timed moves (a commit, a marker), so Pause freezes them too. */
export const useStageClock = () => useStage().clock;

export type ThreadStageProps = Omit<SVGProps<SVGSVGElement>, "aria-label"> & {
  label: string;
  /** "y" draws the threads top to bottom, for the phone layout. */
  axis?: Axis;
  /** Freezes every thread and item where it is. */
  paused?: boolean;
  /** Playback speed. */
  rate?: number;
};

export function ThreadStage({ label, axis = "x", paused = false, rate = 1, children, ...svg }: ThreadStageProps) {
  const [clock] = useState(createClock);
  // Items are drawn in the last group, above every thread and box.
  const [layer, setLayer] = useState<SVGGElement | null>(null);
  useEffect(() => clock.setPaused(paused), [clock, paused]);
  useEffect(() => clock.setRate(rate), [clock, rate]);
  return (
    <svg role="img" aria-label={label} data-axis={axis} {...svg}>
      <Stage.Provider value={{ clock, axis, layer }}>{children}</Stage.Provider>
      <g ref={setLayer} />
    </svg>
  );
}

export type ThreadProps = {
  from: Point;
  /** A new port on the same box edge bends the thread to it. */
  to: Point;
  /** Move to `to` at once. */
  snap?: boolean;
  /** A thread that never changes owner: thin, grey, no port dots. */
  feed?: boolean;
  /** The <FlowItem>s on this thread. */
  children?: ReactNode;
};

export function Thread({ from, to, snap = false, feed = false, children }: ThreadProps) {
  const { clock, axis } = useStage();
  const path = useRef<SVGPathElement>(null);
  const dot = useRef<SVGCircleElement>(null);
  const cross = axis === "x" ? to.y : to.x;
  // Where the port and the control point are now, which is where a retarget starts from.
  const now = useRef({ axis, end: cross, ctrl: cross });
  // Server render and first paint. Never changes, so React leaves the attributes the clock writes alone.
  const [first] = useState(() => ({ d: threadPath(from, to, cross, axis), ...to }));

  useLayoutEffect(() => {
    const draw = ({ end, ctrl }: { end: number; ctrl: number }) => {
      now.current = { axis, end, ctrl };
      const port = axis === "x" ? { x: to.x, y: end } : { x: end, y: to.y };
      path.current!.setAttribute("d", threadPath({ x: from.x, y: from.y }, port, ctrl, axis));
      dot.current?.setAttribute("cx", String(port.x));
      dot.current?.setAttribute("cy", String(port.y));
    };
    const start = now.current;
    const rest = { end: cross, ctrl: cross };
    // A layout switch has nothing to bend from.
    if (snap || start.axis !== axis || (start.end === cross && start.ctrl === cross) || reducedMotion()) return draw(rest);
    draw(start);
    return clock.add((t) => {
      const state = replug(start, cross, t);
      draw(state);
      return !state.done;
    });
  }, [clock, axis, from.x, from.y, to.x, to.y, cross, snap]);

  return (
    <g data-thread={feed ? "feed" : "owned"}>
      <path
        ref={path}
        d={first.d}
        className={`fill-none [stroke-linecap:round] ${feed ? "stroke-edge [stroke-width:1.25px]" : "stroke-accent [stroke-width:1.5px]"}`}
      />
      {!feed && (
        <>
          <circle cx={from.x} cy={from.y} r={3.5} className="fill-plate stroke-accent [stroke-width:1.5px]" />
          <circle ref={dot} cx={first.x} cy={first.y} r={3.5} className="fill-plate stroke-accent [stroke-width:1.5px]" />
        </>
      )}
      <Path.Provider value={path}>{children}</Path.Provider>
    </g>
  );
}

export type FlowItemProps = {
  /** The record's id; fits about 9 characters. */
  label: string;
  /** ms on the stage clock before it leaves. */
  delay?: number;
  /** Once, when it lands; at once under reduced motion. Not called if the stage removes the item first. */
  onArrive?: () => void;
};

/** One record travelling its thread, once. Give each one a `key` that is new for each trip. */
export function FlowItem({ label, delay = 0, onArrive }: FlowItemProps) {
  const { clock, layer } = useStage();
  const path = useContext(Path);
  if (!path) throw new Error("FlowItem needs a <Thread>");
  const node = useRef<SVGGElement>(null);
  const arrive = useRef(onArrive);
  const done = useRef(false);
  const [landed, setLanded] = useState(false);

  useEffect(() => {
    arrive.current = onArrive;
  });
  useEffect(() => {
    if (done.current) return;
    const land = () => {
      done.current = true;
      setLanded(true);
      arrive.current?.();
    };
    if (reducedMotion()) return land();
    return clock.add((t) => {
      if (t >= delay + TIMING.travel) {
        land();
        return false;
      }
      const k = itemProgress(t, delay);
      if (k !== null && node.current && path.current) {
        const point = path.current.getPointAtLength(k * path.current.getTotalLength());
        node.current.setAttribute("transform", `translate(${point.x} ${point.y})`);
        node.current.setAttribute("visibility", "visible");
      }
      return true;
    });
  }, [clock, delay, path]);

  if (!layer || landed) return null;
  return createPortal(
    <g ref={node} data-flow-item="" visibility="hidden">
      <rect x={-27} y={-8} width={54} height={16} rx={8} className="fill-accent" />
      <text textAnchor="middle" y={3.5} className="fill-accent-soft font-mono [font-size:9.5px]">
        {label}
      </text>
    </g>,
    layer,
  );
}
