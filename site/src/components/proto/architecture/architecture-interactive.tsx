"use client";

// N4 interaction: the load toggle, hover, focus and pin over the drawing, and one C11 card for it all.
// Motion: docs/plan/09-motion.md. C11's own hook pins on touch only and owns one trigger, so the state is here.
import { type CSSProperties, type FocusEvent, type KeyboardEvent, type PointerEvent, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useVariantScope, type Variant } from "@/components/page/variant-scope";
import { InspectCard } from "@/components/proto/cards/inspect-card";
import { tableName, type Views } from "@/components/proto/iceberg/iceberg-block/model";
import { Segmented } from "@/components/proto/controls/segmented";
import { FRAME_CHROME, layout } from "@/diagrams/architecture/layout";
import { ArchitectureView } from "@/diagrams/architecture/render";
import type { ArchitectureData } from "@/diagrams/architecture/types";
import type { Step } from "@/player/types";
import { reducedMotion } from "@/lib/motion";
import { inspectContent, tableWrite } from "./inspect";

const OPEN_DELAY = 125;
/** A neighbour entered this soon after a hover card closed (--d-card-out) is a swap, not a first open. */
const SWAP_WINDOW = 200;
/** Room kept between the destination node and the frame's edge when the frame scrolls to it. */
const SCROLL_GAP = 8;
const FOCUSABLE = "a[href], button, summary, [tabindex='0']";

// setLoad remounts everything inside VariantScope, so which diagram's toggle had focus is kept out here.
let refocus: string | null = null;

/** The edges whose data moves at this step: an extract writes a file; a load writes data files or changes rows. */
function movingEdges(step: Step | undefined): string[] {
  if (!step) return [];
  if (step.diff.files.some((f) => f.kind === "extract")) return ["postgres-to-extract", "extract-to-staging"];
  const loads = step.diff.rows.length > 0 || step.diff.files.some((f) => f.kind === "data" && f.op === "write");
  if (!loads) return [];
  // The backfill reads no extract file.
  return step.phase === "backfill" ? ["merge-to-iceberg"] : ["staging-to-merge", "merge-to-iceberg"];
}

type Shown = { id: string; by: "hover" | "focus" };
type Anchor = { x: number; y: number; width: number; height: number };

/** Below Tailwind's sm: the card goes in the page flow. */
const PHONE = "(max-width: 639px)";

function useMedia(query: string) {
  return useSyncExternalStore(
    (change) => {
      const media = window.matchMedia?.(query);
      media?.addEventListener("change", change);
      return () => media?.removeEventListener("change", change);
    },
    () => window.matchMedia?.(query).matches ?? false,
    () => false,
  );
}

export function ArchitectureInteractive({
  data,
  views,
  concept,
}: {
  data: ArchitectureData;
  views: Views;
  concept: Record<string, number>;
}) {
  const { loads, load, setLoad, trace, state, player } = useVariantScope();
  const cardId = useId();
  const root = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  // The drawing's box: the card stays beside or inside it, clear of the toggles above and the controls below.
  const [bounds, setBounds] = useState<Anchor | null>(null);
  const drawing = useRef<HTMLDivElement>(null);
  // The frame is the viewport less FRAME_CHROME: the full drawing, then the compact one, then the vertical one.
  const compact = useMedia(`(max-width: ${layout(data).width + FRAME_CHROME - 1}px)`);
  const narrow = useMedia(`(max-width: ${layout(data, false, true).width + FRAME_CHROME - 1}px)`);
  const phone = useMedia(PHONE);
  const [avoid, setAvoid] = useState<Anchor[]>([]);
  const [labels, setLabels] = useState<Anchor[]>([]);
  const openId = pinned ?? shown?.id ?? null;
  // The card keeps its content while it fades out.
  const [last, setLast] = useState<string | null>(null);
  if (openId && openId !== last) setLast(openId);

  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hoverClosedAt = useRef(-Infinity);
  // Focus caused by a pointer press, or handed back to a trigger, is not keyboard focus.
  const quietFocus = useRef(false);

  const element = (id: string) => root.current!.querySelector<HTMLElement>(`[data-id="${id}"]`);
  const close = () => {
    clearTimeout(timer.current);
    setPinned(null);
    setShown(null);
  };
  const togglePin = (id: string) => {
    clearTimeout(timer.current);
    setShown(null);
    setPinned((was) => (was === id ? null : id));
  };
  const focusQuietly = (id: string) => {
    quietFocus.current = true;
    element(id)?.focus();
    quietFocus.current = false;
  };

  useEffect(() => () => clearTimeout(timer.current), []);

  useLayoutEffect(() => {
    if (refocus !== data.id) return;
    refocus = null;
    root.current!.querySelector<HTMLElement>('[role="radiogroup"] [aria-checked="true"]')?.focus();
  }, [data.id]);

  useLayoutEffect(() => {
    if (!openId) return;
    // The fonts promise can resolve after the diagram is gone.
    let live = true;
    const sync = () => {
      if (!live) return;
      const box = element(openId)?.getBoundingClientRect();
      setAnchor(box ? { x: box.x, y: box.y, width: box.width, height: box.height } : null);
      const area = drawing.current!.getBoundingClientRect();
      setBounds({ x: area.x, y: area.y, width: area.width, height: area.height });
      // The node and its incoming and outgoing edges; for an edge, itself and both ends.
      const own = data.edges.find((e) => e.id === openId);
      const ids = own
        ? [own.id, own.from, own.to]
        : [openId, ...data.edges.filter((e) => e.from === openId || e.to === openId).map((e) => e.id)];
      setAvoid(ids.flatMap((id) => element(id)?.getBoundingClientRect() ?? []));
      setLabels([...drawing.current!.querySelectorAll("svg text")].map((t) => t.getBoundingClientRect()));
    };
    sync();
    document.fonts?.ready.then(sync);
    window.addEventListener("scroll", sync, true);
    window.addEventListener("resize", sync);
    return () => {
      live = false;
      window.removeEventListener("scroll", sync, true);
      window.removeEventListener("resize", sync);
    };
  }, [openId, narrow, data.edges]);

  // The card is below a tall drawing on a phone, so a pin brings it into view.
  useEffect(() => {
    if (phone && pinned) document.getElementById(cardId)?.scrollIntoView?.({ block: "nearest" });
  }, [phone, pinned, cardId]);

  // The frame is narrower than the drawing on some screens: bring the node the step's data ends in into view.
  // Only the frame scrolls (never the page), and only sideways.
  useEffect(() => {
    const frame = drawing.current?.firstElementChild;
    const end = movingEdges(trace.steps[player.index]).at(-1);
    const to = data.edges.find((e) => e.id === end)?.to;
    const node = to && element(to);
    if (!frame || !node) return;
    const f = frame.getBoundingClientRect();
    const n = node.getBoundingClientRect();
    const by = n.right > f.right ? n.right - f.right + SCROLL_GAP : n.left < f.left ? n.left - f.left - SCROLL_GAP : 0;
    if (by) frame.scrollTo({ left: frame.scrollLeft + by, behavior: reducedMotion() ? "auto" : "smooth" });
    // The step and the load are the triggers; the rest is read from them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player.index, load]);

  const order = [...data.nodes, ...data.edges].map((item) => item.id);
  const variant = loads.find((v) => v.id === load)!;

  useEffect(() => {
    if (!openId) return;
    const card = () => document.getElementById(cardId)!;
    const onKey = (e: globalThis.KeyboardEvent) => {
      const inCard = card().contains(document.activeElement);
      if (e.key === "Escape") {
        close();
        // No ring is left behind. Tab still goes on from here: browsers keep the starting point across blur().
        if (inCard) focusQuietly(openId);
        (document.activeElement as HTMLElement | null)?.closest<HTMLElement>("[data-id]")?.blur();
      }
      // defaultPrevented: this Tab is the one that just moved focus into the card.
      if (e.key !== "Tab" || !inCard || e.defaultPrevented) return;
      // The card is outside the drawing in the DOM, so leaving it goes back to where the reader was.
      const inside = [...card().querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (document.activeElement !== inside.at(e.shiftKey ? 0 : -1)) return;
      const next = e.shiftKey ? openId : order.slice(order.indexOf(openId) + 1).find(element);
      if (!next) return;
      e.preventDefault();
      focusQuietly(next);
    };
    const onOutside = (e: Event) => {
      const target = e.target as Element;
      // In the flow the card covers nothing, and a touch scroll to read it starts with a press outside it.
      if (phone && pinned) return;
      if (!card().contains(target) && !(root.current!.contains(target) && target.closest("[data-id]"))) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onOutside);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onOutside);
    };
  });

  const itemProps = (id: string) => ({
    role: "button",
    tabIndex: 0,
    "aria-expanded": openId === id,
    "aria-controls": cardId,
    "aria-haspopup": "dialog" as const,
    onPointerEnter: (e: PointerEvent) => {
      if (e.pointerType === "touch" || pinned) return;
      clearTimeout(timer.current);
      const open = () => setShown({ id, by: "hover" });
      if (shown || Date.now() - hoverClosedAt.current < SWAP_WINDOW) open();
      else timer.current = setTimeout(open, OPEN_DELAY);
    },
    onPointerLeave: (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      clearTimeout(timer.current);
      if (shown?.by !== "hover") return;
      hoverClosedAt.current = Date.now();
      setShown(null);
    },
    onPointerDown: () => {
      quietFocus.current = true;
    },
    onPointerUp: () => {
      quietFocus.current = false;
    },
    onFocus: () => {
      if (!quietFocus.current && !pinned) setShown({ id, by: "focus" });
    },
    onBlur: (e: FocusEvent) => {
      quietFocus.current = false;
      if (!document.getElementById(cardId)?.contains(e.relatedTarget)) {
        setShown((was) => (was?.by === "focus" && was.id === id ? null : was));
      }
    },
    onClick: () => togglePin(id),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        togglePin(id);
      }
      if (e.key !== "Tab" || e.shiftKey || pinned !== id) return;
      const first = document.getElementById(cardId)?.querySelector<HTMLElement>(FOCUSABLE);
      if (!first) return;
      e.preventDefault();
      first.focus();
    },
  });

  // While a card is open, everything its node or edge does not touch is dimmed.
  const edge = data.edges.find((e) => e.id === openId);
  const related = new Set(
    edge
      ? [edge.id, edge.from, edge.to]
      : [openId, ...data.edges.filter((e) => e.from === openId || e.to === openId).flatMap((e) => [e.id, e.from, e.to])],
  );
  const off = variant.dimmed ?? [];
  const dimmed = openId ? [...off, ...order.filter((id) => !related.has(id))] : off;

  const target = [...data.nodes, ...data.edges].find((item) => item.id === last);
  const content = target && inspectContent(data, target, { trace, index: player.index, state, concept }, views);
  const write = tableWrite(trace.steps, player.index);

  // The data file names both tables; the drawing shows the selected load's, and what the step did on the edge.
  const view: ArchitectureData = {
    ...data,
    nodes: data.nodes.map((n) => (n.id === "iceberg" ? { ...n, tables: [tableName(trace)] } : n)),
    edges: data.edges.map((e) => (e.id === "merge-to-iceberg" && write ? { ...e, label: write } : e)),
  };

  const options = (variants: Variant[]) => variants.map((v) => ({ value: v.id, label: v.label }));
  const changeLoad = (id: string) => {
    const group = root.current!.querySelector('[role="radiogroup"]')!;
    if (id !== load && group.contains(document.activeElement)) refocus = data.id;
    setLoad(id);
  };

  return (
    <div ref={root} className="flex min-w-0 flex-col gap-3">
      <div className="mx-auto flex w-full max-w-2xl flex-wrap gap-2">
        <Segmented label="load" variant="text" options={options(loads)} value={load} onChange={changeLoad} />
      </div>
      {/* The server draws left to right; the height is held so nothing below moves when a narrow screen redraws.
          1272 is the vertical query (compact drawing 950 + FRAME_CHROME 323 - 1), written out because Tailwind needs the literal; architecture-layout.test.ts fails if it drifts. */}
      <div
        ref={drawing}
        style={{ "--tall": `${layout(data, true).height + 2}px` } as CSSProperties}
        className="min-w-0 max-[1272px]:min-h-(--tall) [&_[data-id]]:cursor-pointer [&_[data-id]:focus-visible]:outline-1 [&_[data-id]:focus-visible]:outline-offset-3 [&_[data-id]:focus-visible]:outline-focus"
      >
        <ArchitectureView
          data={view}
          vertical={narrow}
          compact={compact}
          accented={movingEdges(trace.steps[player.index])}
          dimmed={dimmed}
          hidden={variant.hidden}
          pinned={pinned}
          itemProps={itemProps}
        />
      </div>
      <InspectCard
        id={cardId}
        mode={phone ? "flow" : "anchor"}
        open={openId !== null}
        anchor={anchor}
        bounds={bounds}
        avoid={avoid}
        whole={labels}
        onClose={
          phone && pinned
            ? () => {
                close();
                // Back to where the reader was, without a ring.
                focusQuietly(pinned);
                element(pinned)?.blur();
              }
            : undefined
        }
        pointer={undefined}
        // A hover or focus card stays click-through, so it never takes the pointer from the drawing.
        interactive={pinned !== null}
        onBlur={() => {}}
        title={content?.title ?? ""}
        body={content?.body ?? []}
        trailer={
          content && (
            // The body face: mono stays for the key-values above.
            <span className="block font-sans">
              <span className="block max-w-80">{content.trailer}</span>
              {content.link && (
                <a
                  href={content.link.href}
                  className="mt-2 inline-block text-ink underline decoration-lo underline-offset-4 focus-visible:outline-1 focus-visible:outline-offset-3 focus-visible:outline-focus"
                >
                  {content.link.label}
                </a>
              )}
            </span>
          )
        }
      />
    </div>
  );
}
