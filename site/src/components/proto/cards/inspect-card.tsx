"use client";

// C11 hover and focus inspect card, ported from the Orders Pipeline Simulator and Iceberg Table Inside Out
// prototypes (docs/component-inventory.md C11).
import { type FocusEvent, Fragment, type PointerEvent, type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { PillButton } from "@/components/proto/controls/pill-button";
import { CodeBlock } from "./code-block";

/** `flow` is not placed: the card is a block where the caller puts it, and takes no room while closed. */
export type InspectMode = "follow" | "anchor" | "flow";
/** `details` folds the part away under that summary. */
export type InspectBody = { details?: string } & (
  | { kind: "json" | "sql"; code: string; wrap?: boolean }
  /** `inline` sets the pairs side by side on one line. */
  | { kind: "kv"; entries: [string, string][]; inline?: boolean }
  | { kind: "table"; columns: string[]; rows: string[][] }
);
export type InspectContent = { title: string; chip?: string; body: InspectBody | InspectBody[]; trailer?: ReactNode };

type Point = { x: number; y: number };
/** Viewport coordinates; a DOMRect fits. */
type Rect = Point & { width: number; height: number };

export function placeCard({
  mode,
  anchor,
  pointer,
  width,
  height,
  viewportWidth,
  viewportHeight,
  bounds,
  avoid,
  whole = [],
}: {
  /** With avoid: boxes (edge labels) the card must not cut: one under a side edge is covered to its end. */
  whole?: Rect[];
  /** The card stays between this box's top and bottom, so it covers nothing above or below it. */
  bounds?: Rect;
  /** With bounds: boxes to keep uncovered, where a position that does so exists; else the one covering least. */
  avoid?: Rect[];
  mode: InspectMode;
  anchor: Rect;
  pointer?: Point;
  width: number;
  height: number;
  viewportWidth: number;
  viewportHeight: number;
}): Point & { side: "left" | "right" | "top" | "bottom" } {
  if (bounds) {
    // Inside the visible part of the bounds when the card fits there, else inside the bounds.
    const end = bounds.y + bounds.height;
    const top = Math.max(bounds.y, 6);
    const bottom = Math.min(end, viewportHeight - 6);
    const [lo, hi] = bottom - top >= height ? [top, bottom] : [bounds.y, end];
    const hold = (y: number) => Math.max(lo, Math.min(y, hi - height));
    const beside = hold(anchor.y + anchor.height / 2 - height / 2);
    const right = anchor.x + anchor.width + 14;
    const left = anchor.x - width - 14;
    const x = Math.max(6, Math.min(viewportWidth - width - 6, anchor.x + anchor.width / 2 - width / 2));
    const below = anchor.y + anchor.height + 14;
    const above = anchor.y - height - 14;
    // In order of preference.
    const places: (Point & { side: "left" | "right" | "top" | "bottom" })[] = [];
    if (right + width <= viewportWidth - 6) places.push({ x: right, y: beside, side: "right" });
    if (left >= 6) places.push({ x: left, y: beside, side: "left" });
    if (!places.length || avoid) {
      const under = { x, y: hold(below), side: "bottom" as const };
      const over = { x, y: hold(above), side: "top" as const };
      places.push(...(below + height <= end ? [under, over] : [over, under]));
    }
    if (!avoid) return places[0];
    // Beside the node but level with the top or the bottom of the bounds, clear of a horizontal edge.
    for (const p of places.filter((p) => p.side === "left" || p.side === "right")) {
      places.push({ ...p, y: hold(lo) }, { ...p, y: hold(hi) });
    }
    // Past everything to keep clear: an elbow can reach further than the node itself.
    const start = Math.min(...avoid.map((r) => r.x)) - width - 14;
    const past = Math.max(...avoid.map((r) => r.x + r.width)) + 14;
    for (const y of [beside, hold(lo), hold(hi)]) {
      if (past + width <= viewportWidth - 6) places.push({ x: past, y, side: "right" });
      if (start >= 6) places.push({ x: start, y, side: "left" });
    }
    const covered = (p: Point) =>
      avoid.reduce(
        (sum, r) =>
          sum +
          Math.max(0, Math.min(p.x + width, r.x + r.width) - Math.max(p.x, r.x)) *
            Math.max(0, Math.min(p.y + height, r.y + r.height) - Math.max(p.y, r.y)),
        0,
      );
    const best = places.reduce((best, p) => (covered(p) < covered(best) ? p : best));
    // A label half under the card leaves a sliver that reads as a stray glyph.
    for (const r of whole) {
      if (r.y >= best.y + height || r.y + r.height <= best.y) continue;
      const edge = best.x + width;
      if (r.x < edge && edge < r.x + r.width) best.x = r.x + r.width + 2 - width;
      else if (r.x < best.x && best.x < r.x + r.width) best.x = r.x - 2;
    }
    return best;
  }
  // Solids: centred above the object, below it when there is no room.
  if (mode === "anchor") {
    const above = anchor.y - height - 14;
    const x = Math.max(6, Math.min(viewportWidth - width - 6, anchor.x + anchor.width / 2 - width / 2));
    return above < 6 ? { x, y: anchor.y + anchor.height + 14, side: "bottom" } : { x, y: above, side: "top" };
  }
  // Follow: 18 px to the right of the pointer (of the anchor on focus), the other side near the right edge.
  let x = (pointer ? pointer.x : anchor.x + anchor.width) + 18;
  let side: "left" | "right" = "right";
  if (x + width > viewportWidth - 8) {
    x = (pointer ?? anchor).x - width - 18;
    side = "left";
  }
  const top = (pointer ?? anchor).y;
  let y = top - height - 14;
  if (y < 8) y = top + 18;
  y = Math.min(y, viewportHeight - height - 8);
  return { x: Math.max(8, x), y: Math.max(8, y), side };
}

/** Wires one trigger (HTML or SVG) to one card: hover, keyboard focus, Esc, and tap to pin on touch. */
// `clickPins`: a mouse click pins the card too, for a card that has to be scrolled.
export function useInspectCard({ mode = "follow", defaultOpen = false, clickPins = false }: { mode?: InspectMode; defaultOpen?: boolean; clickPins?: boolean }) {
  const id = useId();
  const [trigger, setTrigger] = useState<Element | null>(null);
  const [openedBy, setOpenedBy] = useState<"hover" | "focus" | "pin" | null>(defaultOpen ? "pin" : null);
  const [anchor, setAnchor] = useState<Rect | null>(null);
  const [pointer, setPointer] = useState<(Point & { moved: boolean }) | undefined>();
  // Set between pointerdown and click, so focus caused by a pointer does not count as keyboard focus.
  const pressedWith = useRef<string | null>(null);
  // Set while Esc hands focus back to the trigger, so that focus does not reopen the card.
  const returning = useRef(false);
  const open = openedBy !== null;

  useEffect(() => {
    if (!open || !trigger) return;
    const sync = () => setAnchor(trigger.getBoundingClientRect());
    const inCard = (node: EventTarget | null) => !!document.getElementById(id)?.contains(node as Node | null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpenedBy(null);
      if (!inCard(document.activeElement)) return;
      returning.current = true;
      (trigger as HTMLElement | SVGElement).focus();
      returning.current = false;
    };
    const onOutside = (e: Event) => {
      if (!trigger.contains(e.target as Node) && !inCard(e.target)) setOpenedBy(null);
    };
    sync();
    // A late web font changes the card size, so place it again.
    document.fonts?.ready.then(sync);
    window.addEventListener("scroll", sync, true);
    window.addEventListener("resize", sync);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onOutside);
    return () => {
      window.removeEventListener("scroll", sync, true);
      window.removeEventListener("resize", sync);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onOutside);
    };
  }, [open, trigger, id]);

  // Focus moving between the trigger and its card keeps the card; focus leaving both closes it.
  const blur = (e: FocusEvent) => {
    const next = e.relatedTarget;
    if (next && (next === trigger || document.getElementById(id)?.contains(next))) return;
    setOpenedBy((by) => (by === "hover" ? by : null));
  };

  const track = (e: PointerEvent, moved: boolean) => {
    if (e.pointerType === "touch") return;
    setPointer(mode === "follow" ? { x: e.clientX, y: e.clientY, moved } : undefined);
  };

  return {
    triggerProps: {
      ref: setTrigger,
      "aria-expanded": open,
      "aria-controls": id,
      "aria-haspopup": "dialog" as const,
      onPointerEnter: (e: PointerEvent) => {
        if (e.pointerType === "touch") return;
        track(e, false);
        setOpenedBy((by) => by ?? "hover");
      },
      onPointerMove: (e: PointerEvent) => track(e, true),
      onPointerLeave: (e: PointerEvent) => {
        if (e.pointerType !== "touch") setOpenedBy((by) => (by === "hover" ? null : by));
      },
      onPointerDown: (e: PointerEvent) => {
        pressedWith.current = e.pointerType;
      },
      onFocus: () => {
        if (returning.current || pressedWith.current) return;
        setPointer(undefined);
        setOpenedBy("focus");
      },
      onBlur: (e: FocusEvent) => {
        pressedWith.current = null;
        blur(e);
      },
      onClick: () => {
        if (pressedWith.current === "touch" || (clickPins && pressedWith.current)) {
          setPointer(undefined);
          // A mouse is already hovering when it clicks, so "hover" pins rather than closes.
          setOpenedBy((by) => (by === null || by === "hover" ? "pin" : null));
        }
        pressedWith.current = null;
      },
    },
    // A hover card stays click-through: taking the pointer would end the hover that holds it open.
    cardProps: { id, mode, open, anchor, pointer, interactive: open && openedBy !== "hover", onBlur: blur },
  };
}

export function InspectCard({
  id,
  mode,
  open,
  anchor,
  pointer,
  interactive,
  onBlur,
  title,
  chip,
  body,
  trailer,
  bounds,
  avoid,
  whole,
  onClose,
}: InspectContent &
  ReturnType<typeof useInspectCard>["cardProps"] & { bounds?: Rect | null; avoid?: Rect[]; whole?: Rect[]; onClose?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);

  const flow = mode === "flow";
  // Opening or closing a <details> changes the card's size, so it is placed again.
  const [, setUnfolded] = useState(0);

  // The card's own size decides where it goes, so place it after layout and before paint.
  useLayoutEffect(() => {
    const card = ref.current;
    if (!card) return;
    if (flow) card.style.transform = "";
    if (flow || !open || !anchor) return;
    const { x, y, side } = placeCard({
      mode,
      anchor,
      pointer,
      bounds: bounds ?? undefined,
      avoid,
      whole,
      width: card.offsetWidth,
      height: card.offsetHeight,
      viewportWidth: document.documentElement.clientWidth,
      viewportHeight: document.documentElement.clientHeight,
    });
    card.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
    card.dataset.side = side;
  });

  const timing = `var(${open ? "--d-card-in" : "--d-card-out"}) var(--ease-hl)`;
  const transition = [`opacity ${timing}`, `translate ${timing}`, `visibility ${timing}`];
  // --d-scan-step is the 250 ms token (02 has no follow token). It only applies once the pointer moves.
  if (open && pointer?.moved) transition.push("transform var(--d-scan-step) var(--ease-hl)");

  return (
    <div
      ref={ref}
      id={id}
      role="dialog"
      aria-labelledby={`${id}-title`}
      // A press on plain card content focuses the card, so it counts as inside.
      tabIndex={-1}
      onBlur={onBlur}
      // Still visible while it fades out, so `inert` is what takes it out of the tab order at once.
      inert={!open}
      data-state={open ? "open" : "closed"}
      style={{ transition: transition.join(", ") }}
      className={`${
        flow ? `relative w-full scroll-m-4 ${open ? "" : "hidden"}` : "fixed left-0 top-0 z-20 w-max max-w-[min(420px,calc(100vw-24px))]"
      } rounded-md border border-edge bg-plate p-4 text-left font-mono text-mono-sm text-ink tabular-nums ${
        interactive ? "pointer-events-auto" : "pointer-events-none"
      } ${
        open ? "visible opacity-100" : "invisible translate-y-1.5 opacity-0 motion-reduce:translate-y-0"
      }`}
    >
      <div className="mb-3 flex items-center justify-between gap-4">
        <strong id={`${id}-title`} className="font-sans text-card-title">
          {title}
        </strong>
        {chip && (
          <span className="whitespace-nowrap rounded-full border border-mid px-2 py-0.5 text-mono-xs text-muted-foreground">
            {chip}
          </span>
        )}
        {onClose && <PillButton onClick={onClose}>Close details</PillButton>}
      </div>
      <div className="flex flex-col gap-3">
        {[body].flat().map((part, i) =>
          part.details ? (
            // Keyed by title: another item's card starts folded.
            <details key={`${title}:${i}`} onToggle={() => setUnfolded((n) => n + 1)}>
              <summary className="cursor-pointer text-muted-foreground hover:text-ink focus-visible:outline-1 focus-visible:outline-offset-3 focus-visible:outline-focus">
                {part.details}
              </summary>
              <div className="pt-2">
                <Body part={part} />
              </div>
            </details>
          ) : (
            <Body key={i} part={part} />
          ),
        )}
      </div>
      {trailer && <div className="px-1 pt-2 text-muted-foreground">{trailer}</div>}
    </div>
  );
}

/** Scrolls a table that does not fit; focusable only then, as C12 does for code. */
function Scroller({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);

  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setOverflows(el.scrollWidth > el.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(el.firstElementChild!);
    return () => observer.disconnect();
  }, [children]);

  return (
    <div
      ref={box}
      role="group"
      aria-label="Table"
      tabIndex={overflows ? 0 : undefined}
      className="overflow-x-auto rounded-sm border border-mid focus-visible:outline-1 focus-visible:outline-offset-3 focus-visible:outline-focus"
    >
      {children}
    </div>
  );
}

function Body({ part }: { part: InspectBody }) {
  if (part.kind === "kv" && part.inline)
    return (
      <dl className="flex flex-wrap gap-x-6 gap-y-1 px-0.5">
        {part.entries.map(([key, value]) => (
          <div key={key} className="flex gap-2">
            <dt className="text-muted-foreground">{key}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    );

  if (part.kind === "kv")
    return (
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 px-0.5">
        {part.entries.map(([key, value]) => (
          <Fragment key={key}>
            <dt className="text-muted-foreground">{key}</dt>
            <dd className="text-right">{value}</dd>
          </Fragment>
        ))}
      </dl>
    );

  if (part.kind === "table") {
    const numeric = part.columns.map((_, c) => part.rows.every((row) => /^\d+(\.\d+)?$/.test(row[c])));
    const align = (c: number) => (numeric[c] ? "text-right" : "text-left");
    return (
      <Scroller>
        <table className="w-full border-collapse">
          <thead>
            <tr>
              {part.columns.map((column, c) => (
                <th key={column} className={`h-7 px-2 text-mono-xs font-normal text-muted-foreground ${align(c)}`}>
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {part.rows.map((row) => (
              // A row added while the card is mounted slides in (prototype: opacity 0, y -6, 400 ms).
              <tr
                key={row.join("|")}
                className="transition-[opacity,translate] duration-400 ease-hl motion-reduce:transition-none starting:-translate-y-1.5 starting:opacity-0"
              >
                {row.map((cell, c) => (
                  <td
                    key={c}
                    className={`h-7 whitespace-nowrap border-t border-lo px-2 ${align(c)} ${c === 0 ? "text-muted-foreground" : ""}`}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Scroller>
    );
  }

  return <CodeBlock lang={part.kind} code={part.code} wrap={part.wrap} inCard />;
}
