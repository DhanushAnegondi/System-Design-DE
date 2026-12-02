"use client";

// The stage and its interaction (Iceberg Table Inside Out.html:306-389): open on hover or focus, drag to turn,
// the view switch and `keep open`, and the card of the file being pointed at.
import { type PointerEvent as ReactPointerEvent, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { InspectCard } from "@/components/proto/cards/inspect-card";
import { Segmented } from "@/components/proto/controls/segmented";
import { duration } from "@/lib/motion";
import type { State } from "@/player/types";
import { cardFor } from "./cards";
import { type BlockItem, type BlockModel, type Views } from "./model";
import { useTween } from "./motion";
import { dragCamera, shortestAzimuth } from "./projection";
import { type ItemHandlers, Scene } from "./scene";
import { type ViewId, VIEWS } from "./views";

const HIT_PX = 24;

type Inspected = { path: string; open: boolean; anchor: DOMRect; pointer?: { x: number; y: number; moved: boolean } };

const LEGEND = [
  ["write", "bg-(--state-write-top)"],
  ["read", "border-2 border-(--state-read)"],
  ["current", "bg-(--state-current-top)"],
  ["not in current snapshot", "border border-dashed border-(--state-dead-stroke)"],
];

export function Stage({
  started,
  model,
  state,
  views,
  clock,
  defaultView,
  defaultOpen,
  onInspect,
}: {
  /** The story has left its rest state. */
  started: boolean;
  model: BlockModel;
  state: State;
  views: Views;
  clock: number;
  defaultView: ViewId;
  /** Starts with `keep open` on (the lab's open state). */
  defaultOpen?: boolean;
  /** The story waits while a file is being read. */
  onInspect: (open: boolean) => void;
}) {
  const cardId = useId();
  const [opened, setOpenState] = useState(false);
  // `keep open`: null until the reader chooses. Then it follows the story, so a step taken from controls outside
  // the stage is never shown on a closed block, and at rest the block is closed as in the prototype.
  const [kept, setPinned] = useState<boolean | null>(defaultOpen || null);
  const pinned = kept ?? started;
  const open = opened || pinned;
  const [view, setView] = useState<ViewId | null>(defaultView);
  const [inspected, setInspected] = useState<Inspected | null>(null);
  const angles = useTween<{ a: number; e: number }>({ ...VIEWS[defaultView].camera });
  const opening = useTween({ ex: 0 });
  const drag = useRef<{ moved: boolean } | null>(null);
  // FI-1: a file answers the pointer in at least 24 CSS px, which is more drawing units the smaller the drawing is shown.
  const [hit, setHit] = useState(0);
  const svgRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const svg = svgRef.current!;
    const size = () => {
      const width = svg.getBoundingClientRect().width; // 0 before layout: no hit squares yet
      setHit(width ? Math.ceil((HIT_PX * 900) / width) : 0);
    };
    size();
    if (typeof ResizeObserver === "undefined") return; // jsdom
    const observer = new ResizeObserver(size);
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  function show(path: string, target: Element, pointer?: { x: number; y: number; moved: boolean }) {
    if (!inspected?.open) onInspect(true);
    setInspected({ path, open: true, anchor: target.getBoundingClientRect(), pointer });
  }
  function hide() {
    if (!inspected?.open) return;
    onInspect(false);
    setInspected({ ...inspected, open: false });
  }
  function setOpen(next: boolean) {
    setOpenState(next);
    if (!next) hide();
  }
  const move = useEffectEvent((ex: number) => opening.to({ ex }, duration.camera));
  useEffect(() => move(open ? 1 : 0), [open]);

  function chooseView(id: ViewId) {
    setView(id);
    setPinned(true);
    setOpen(true);
    const { a, e } = VIEWS[id].camera;
    angles.to({ a: shortestAzimuth(angles.now.current.a, a), e }, duration.view);
  }

  // Window listeners, so a drag that leaves the stage keeps turning the block.
  function startDrag(down: ReactPointerEvent<SVGSVGElement>) {
    if (down.button !== 0) return;
    const stage = down.currentTarget.closest("section")!;
    const touch = down.pointerType === "touch";
    if (!open) {
      if (touch) setPinned(true);
      setOpen(true);
    }
    if (touch && !(down.target as Element).closest("[data-path], [data-hit]")) hide();
    const from = { x: down.clientX, y: down.clientY, ...angles.now.current };
    const current = { moved: false };
    drag.current = current;

    const move = (e: PointerEvent) => {
      if (e.pointerId !== down.pointerId) return;
      const dx = e.clientX - from.x;
      const dy = e.clientY - from.y;
      if (!current.moved && Math.hypot(dx, dy) <= 4) return;
      if (!current.moved) {
        current.moved = true;
        setView(null);
        setInspected(null);
        onInspect(false);
      }
      angles.set(dragCamera(from, dx, dy));
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== down.pointerId) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      const box = stage.getBoundingClientRect();
      const outside = e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom;
      // After the click that ends this drag has been dispatched.
      setTimeout(() => (drag.current = null));
      if (current.moved && outside && !touch && !pinned) setOpen(false);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  const itemProps: ItemHandlers = (item: BlockItem) => ({
    "aria-describedby": inspected?.open && inspected.path === item.path ? cardId : undefined,
    onPointerEnter: (e) => {
      if (open && e.pointerType !== "touch" && !drag.current?.moved) {
        show(item.path, e.currentTarget, { x: e.clientX, y: e.clientY, moved: false });
      }
    },
    onPointerMove: (e) => {
      if (open && e.pointerType !== "touch" && !drag.current?.moved) {
        show(item.path, e.currentTarget, { x: e.clientX, y: e.clientY, moved: true });
      }
    },
    onPointerLeave: (e) => {
      // From a file's mark to its own hit area (or back) the file is still pointed at.
      const to = e.relatedTarget instanceof Element ? e.relatedTarget.closest("[data-path], [data-hit]") : null;
      if (e.pointerType !== "touch" && (to?.getAttribute("data-path") ?? to?.getAttribute("data-hit")) !== item.path) hide();
    },
    onFocus: (e) => show(item.path, e.currentTarget),
    onBlur: hide,
    onClick: (e) => {
      if (!drag.current?.moved) show(item.path, e.currentTarget);
    },
    onKeyDown: (e) => {
      if (e.key === "Escape") hide();
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        show(item.path, e.currentTarget);
      }
    },
  });

  const shown = inspected && model.items.find((i) => i.path === inspected.path);
  const hint = !open ? "Hover the block to open it" : pinned ? "Drag to turn it · hover a file for its data" : "Drag to turn it · move away to close";

  return (
    <section
      role="group"
      tabIndex={0}
      aria-label="Iceberg table in 3D. Hover or focus to open it; drag to rotate; use the view buttons for eye level and 2D."
      data-open={open}
      data-camera={`${Math.round(angles.value.a)} ${Math.round(angles.value.e)}`}
      onPointerEnter={(e) => {
        if (e.pointerType !== "touch") setOpen(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== "touch" && !pinned && !drag.current) setOpen(false);
      }}
      onFocus={() => setOpen(true)}
      onBlur={(e) => {
        if (!pinned && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      className="flex min-h-0 min-w-0 flex-[999_1_600px] flex-col gap-2 rounded-xl border border-lo px-4 py-3 outline-none focus-visible:border-focus"
    >
      <ul aria-label="Legend" className="flex flex-wrap justify-end gap-4 font-mono text-mono-sm text-muted-foreground">
        {LEGEND.map(([word, swatch]) => (
          <li key={word} className="inline-flex items-center gap-2">
            <i aria-hidden="true" className={`h-2 w-4 rounded-full ${swatch}`} />
            {word}
          </li>
        ))}
      </ul>
      <svg
        ref={svgRef}
        // The camera frames 900 x 700; the open block uses y 76 to 625, so the empty bands are cut off.
        viewBox="0 50 900 600"
        onPointerDown={startDrag}
        // Narrow screens scale the drawing to under half size: bigger layer names, no file name patterns.
        className={`block h-auto min-h-0 w-full grow touch-none select-none max-sm:[&_text]:text-[28px] max-sm:[&_text+text]:hidden ${
          open ? "cursor-grab active:cursor-grabbing" : ""
        }`}
      >
        <Scene
          model={model}
          angles={angles.value}
          ex={opening.value.ex}
          clock={clock}
          selected={inspected?.open ? inspected.path : null}
          focusable={open}
          itemProps={itemProps}
          hit={hit}
        />
      </svg>
      {inspected && shown && (
        <InspectCard
          id={cardId}
          mode="follow"
          open={inspected.open}
          anchor={inspected.anchor}
          pointer={inspected.pointer}
          interactive={false}
          onBlur={() => {}}
          {...cardFor(shown, model.table, state, views)}
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <span className="font-mono text-mono-md text-muted-foreground">{hint}</span>
        <Segmented
          label="View"
          variant="view"
          options={Object.values(VIEWS).map(({ id, label }) => ({ value: id, label }))}
          value={view ?? ""}
          onChange={(id) => chooseView(id as ViewId)}
          toggle={{
            label: "keep open",
            pressed: pinned,
            onChange: (pressed) => {
              setPinned(pressed);
              setOpen(pressed);
            },
          }}
        />
      </div>
    </section>
  );
}
