"use client";

// C9 Iceberg block, ported from `components/prototypes/Iceberg Table Inside Out.html`. The trace and the step
// come from the surrounding PlayerProvider; the block has no timeline of its own.
import { useRef } from "react";
import { usePlayer, usePlayerState, useTrace } from "@/player/provider";
import { blockModel, panelModel, type Scans, type Views } from "./model";
import { useStepClock } from "./motion";
import { Panel } from "./panel";
import { stepLength } from "./scene";
import { Stage } from "./stage";
import type { ViewId } from "./views";

export type { Scans, ScanView, Views } from "./model";
export type { ViewId } from "./views";

export function IcebergBlock({ views, defaultView = "3d", defaultOpen, scans }: { views: Views; defaultView?: ViewId; defaultOpen?: boolean; scans?: Scans }) {
  const trace = useTrace();
  const { index, status, play, pause } = usePlayer();
  const state = usePlayerState((s) => s.state);
  const model = blockModel(trace, index, state, views, scans);
  const clock = useStepClock(index, stepLength(model));
  const resume = useRef(false);

  return (
    <div data-tool="iceberg" className="flex min-h-0 w-full grow flex-wrap items-stretch gap-5 lg:flex-nowrap">
      <Stage
        started={index >= 0 || status === "playing"}
        model={model}
        state={state}
        views={views}
        clock={clock}
        defaultView={defaultView}
        defaultOpen={defaultOpen}
        onInspect={(open) => {
          if (open && status === "playing") {
            resume.current = true;
            pause();
          } else if (!open && resume.current) {
            resume.current = false;
            play();
          }
        }}
      />
      <Panel {...panelModel(trace, index, state, views)} />
    </div>
  );
}
