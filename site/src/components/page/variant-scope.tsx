"use client";

// The page's selected design variant (03 section 5.1): `load` picks the trace the one player replays,
// `run` is a phase of that trace. The player knows nothing about variants.
import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from "react";
import { type Packed, unpack } from "@/lib/pack";
import { PlayerProvider, usePlayer, usePlayerState, useTrace } from "@/player/provider";
import type { Trace } from "@/player/types";
import { firstStepOfPhase } from "@/player/reduce";
import { readParam, writeHash, writeParam } from "@/player/url";

/** One entry of an architecture file's `variants`: `load` entries name a trace, `run` entries a phase. */
export interface Variant {
  axis: string;
  id: string;
  label: string;
  trace?: string;
  phase?: string;
  active?: string[];
  dimmed?: string[];
  hidden?: string[];
}

const PLAYER = "qp";
/** The hash key of the selected load; absent for the default one. */
const LOAD = "load";
const never = () => () => {};

const ScopeContext = createContext<{ loads: Variant[]; runs: Variant[]; load: string; setLoad: (id: string, phase: string) => void } | null>(null);

/** `traces` must hold the trace of every `load` variant. The first variant of each axis is the default. */
export function VariantScope({ variants, traces: sent, children }: { variants: Variant[]; traces: Trace[] | Packed<Trace[]>; children: ReactNode }) {
  const [traces] = useState(() => unpack(sent));
  const loads = variants.filter((v) => v.axis === "load");
  const runs = variants.filter((v) => v.axis === "run");
  // The server cannot see the hash, so it is read once, after hydration. Until then the player leaves it alone:
  // the default load's player would cut the linked step to its own length.
  const hydrated = useSyncExternalStore(never, () => true, () => false);
  const [chosen, select] = useState<string | null>(null);
  if (hydrated && chosen === null) {
    const linked = readParam(window.location.hash, LOAD);
    select(loads.find((v) => v.id === linked)?.id ?? loads[0].id);
  }
  const load = chosen ?? loads[0].id;
  const kept = load === loads[0].id ? undefined : ([LOAD, load] as const);

  const traceOf = (id: string) => {
    const variant = loads.find((v) => v.id === id);
    if (!variant) throw new Error(`no load variant ${id}`);
    const trace = traces.find((t) => t.id === variant.trace);
    if (!trace) throw new Error(`no trace ${variant.trace}`);
    return trace;
  };
  const trace = traceOf(load);

  const setLoad = (id: string, phase: string) => {
    if (id === load) return;
    // The new player reads its first step from the hash: the same run's first step in the new trace.
    const first = firstStepOfPhase(traceOf(id), phase) ?? 0;
    const { pathname, search, hash } = window.location;
    const next = writeParam(writeHash(hash, PLAYER, first), LOAD, id === loads[0].id ? null : id);
    window.history.replaceState(window.history.state, "", pathname + search + next);
    select(id);
  };

  return (
    <ScopeContext.Provider value={{ loads, runs, load, setLoad }}>
      <PlayerProvider key={trace.id} id={chosen === null ? undefined : PLAYER} keep={kept} trace={trace}>
        {children}
      </PlayerProvider>
    </ScopeContext.Provider>
  );
}

/**
 * The selected variants and the player they drive. `run` is read from the current step, so it follows stepping.
 * `setLoad` keeps the run and remounts everything inside the scope.
 */
export function useVariantScope() {
  const scope = useContext(ScopeContext);
  if (!scope) throw new Error("useVariantScope needs a <VariantScope>");
  const player = usePlayer();
  const trace = useTrace();
  const state = usePlayerState((s) => s.state);
  const phase = trace.steps[Math.max(player.index, 0)].phase;

  const setRun = (id: string) => {
    const variant = scope.runs.find((v) => v.id === id);
    const first = trace.steps.findIndex((s) => s.phase === variant?.phase);
    if (!variant || first < 0) throw new Error(`no run variant ${id}`);
    player.seek(first);
  };

  const setLoad = (id: string) => scope.setLoad(id, phase);

  return { ...scope, setLoad, run: scope.runs.find((v) => v.phase === phase)?.id, setRun, trace, state, player };
}
