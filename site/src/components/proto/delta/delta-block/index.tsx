"use client";

// C7 Delta block, ported from components/prototypes/delta-lake-teal-fill. The trace and the step come from the
// surrounding PlayerProvider. 2D is the prototype's drawing; 3D and eye level use the Iceberg block's camera.
import { type PointerEvent as ReactPointerEvent, useEffect, useEffectEvent, useRef, useState } from "react";
import { InspectCard, useInspectCard } from "@/components/proto/cards/inspect-card";
import { Segmented } from "@/components/proto/controls/segmented";
import { useStepClock, useTween } from "@/components/proto/iceberg/iceberg-block/motion";
import { dragCamera, shortestAzimuth } from "@/components/proto/iceberg/iceberg-block/projection";
import { type ViewId, VIEWS } from "@/components/proto/iceberg/iceberg-block/views";
import { duration } from "@/lib/motion";
import { usePlayer, usePlayerState, useTrace } from "@/player/provider";
import { Actions } from "./actions";
import { cardFor } from "./cards";
import { Flat, type ItemHandlers } from "./flat";
import { deltaModel, versionWritten, type Views } from "./model";
import { Solid } from "./solid";
import { moment, stepLength } from "./timeline";

export type { Views } from "./model";

export function DeltaBlock({ views, defaultView = "3d" }: { views: Views; defaultView?: ViewId }) {
  const trace = useTrace();
  const { index, status, play, pause, seek } = usePlayer();
  const state = usePlayerState((s) => s.state);
  const model = deltaModel(trace, index, state, views);
  const clock = useStepClock(index, stepLength(model));

  const [view, setView] = useState<ViewId | null>(defaultView);
  const angles = useTween<{ a: number; e: number }>({ ...VIEWS[defaultView].camera });
  const dragged = useRef(false);

  const { triggerProps, cardProps } = useInspectCard({ mode: "follow" });
  const [inspected, setInspected] = useState<string | null>(null);

  // The story waits while a commit or a file is being read.
  const resume = useRef(false);
  const hold = useEffectEvent((open: boolean) => {
    if (open && status === "playing") {
      resume.current = true;
      pause();
    } else if (!open && resume.current) {
      resume.current = false;
      play();
    }
  });
  useEffect(() => hold(cardProps.open), [cardProps.open]);

  const itemProps: ItemHandlers = (key) => {
    const point = (target: Element) => {
      setInspected(key);
      triggerProps.ref(target);
    };
    return {
      "aria-describedby": cardProps.open && inspected === key ? cardProps.id : undefined,
      onPointerEnter: (e) => {
        point(e.currentTarget);
        triggerProps.onPointerEnter(e);
      },
      onPointerMove: triggerProps.onPointerMove,
      onPointerLeave: triggerProps.onPointerLeave,
      onPointerDown: triggerProps.onPointerDown,
      onFocus: (e) => {
        point(e.currentTarget);
        triggerProps.onFocus();
      },
      onBlur: triggerProps.onBlur,
      onClick: (e) => {
        point(e.currentTarget);
        if (!dragged.current) triggerProps.onClick();
      },
    };
  };

  function chooseView(id: ViewId) {
    setView(id);
    const { a, e } = VIEWS[id].camera;
    angles.to({ a: shortestAzimuth(angles.now.current.a, a), e }, duration.view);
  }

  // Window listeners, so a drag that leaves the stage keeps turning the block. The 2D view does not turn.
  function startDrag(down: ReactPointerEvent<SVGSVGElement>) {
    dragged.current = false;
    if (down.button !== 0 || view === "2d") return;
    const from = { x: down.clientX, y: down.clientY, ...angles.now.current };
    const move = (e: PointerEvent) => {
      const dx = e.clientX - from.x;
      const dy = e.clientY - from.y;
      if (!dragged.current && Math.hypot(dx, dy) <= 4) return;
      dragged.current = true;
      setView(null);
      angles.set(dragCamera(from, dx, dy));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  const now = moment(model, clock);
  const flat = view === "2d";
  const content = inspected ? cardFor(model, inspected, views) : null;

  return (
    <div data-tool="delta" className="flex min-h-0 w-full grow flex-wrap items-stretch gap-5 lg:flex-nowrap">
      <section
        role="group"
        aria-label="Delta table: the transaction log above its Parquet files. Use the view buttons for 3D, eye level and 2D."
        data-view={view ?? "turned"}
        data-camera={`${Math.round(angles.value.a)} ${Math.round(angles.value.e)}`}
        className="flex min-h-0 min-w-0 flex-[999_1_600px] flex-col gap-2 rounded-xl border border-lo px-4 py-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="flex flex-col gap-1 font-mono">
            <span className="text-mono-md">delta lake · orders</span>
            <span className="text-mono-sm text-muted-foreground">{model.summary}</span>
            {model.readSummary && <span className="text-mono-sm text-ink">{model.readSummary}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span aria-hidden className="font-mono text-mono-sm text-muted-foreground">
              Jump to commit
            </span>
            <Segmented
              label="Jump to commit"
              variant="pills"
              options={model.commits.map((c) => ({ value: String(c.version), label: `v${c.version}` }))}
              value={String(model.version)}
              onChange={(v) => seek(trace.steps.findIndex((s) => versionWritten(s) === Number(v)))}
            />
          </div>
        </div>
        <svg
          key={flat ? "flat" : "solid"}
          // The prototype's 680 x 450, with room above its first label; the projected block uses its own frame.
          viewBox={flat ? "0 0 680 450" : "56 40 688 560"}
          onPointerDown={startDrag}
          className={`block h-auto min-h-0 w-full grow touch-pan-y select-none overflow-visible font-mono animate-in fade-in duration-(--d-view) motion-reduce:animate-none ${
            flat ? "" : "cursor-grab active:cursor-grabbing"
          }`}
        >
          {flat ? (
            <Flat model={model} now={now} itemProps={itemProps} />
          ) : (
            <Solid model={model} now={now} angles={angles.value} itemProps={itemProps} />
          )}
        </svg>
        {content && <InspectCard {...cardProps} interactive={false} {...content} />}
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <span className="font-mono text-mono-md text-muted-foreground">
            {flat ? "Hover a commit or a file for its contents." : "Hover a commit or a file. Drag to turn it."}
          </span>
          <Segmented
            label="View"
            variant="view"
            options={Object.values(VIEWS).map(({ id, label }) => ({ value: id, label }))}
            value={view ?? ""}
            onChange={(id) => chooseView(id as ViewId)}
          />
        </div>
      </section>
      <Actions model={model} />
    </div>
  );
}
