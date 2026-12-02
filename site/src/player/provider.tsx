"use client";

// The player's React surface: provider (timers, reduced motion, URL hash) and hooks. No UI.
import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { playerKey } from "./keyboard";
import { dwell, moveDuration } from "./machine";
import { primaryMove } from "./reduce";
import { createPlayerStore, type PlayerStore } from "./store";
import type { FileChange, MotionCtrl, Move, SimState, Speed, Step, Trace } from "./types";
import { parseHash, writeHash, writeParam } from "./url";

const PlayerContext = createContext<PlayerStore | null>(null);

function useStore(): PlayerStore {
  const store = useContext(PlayerContext);
  if (!store) throw new Error("player hooks need a <PlayerProvider>");
  return store;
}

function useCtx(store: PlayerStore) {
  return useSyncExternalStore(store.subscribe, store.ctx, store.ctx);
}

/**
 * `id` is the URL hash key; without one the URL is neither read nor written. `keep` is a hash pair written back
 * with every step. The trace is read once: to swap traces, give the provider `key={trace.id}`.
 */
export function PlayerProvider({
  id,
  keep,
  trace,
  stepMs,
  children,
}: {
  id?: string;
  /** Movement time, by step id, of the steps whose stage sets its own. */
  stepMs?: Readonly<Record<string, number>>;
  keep?: readonly [string, string];
  trace: Trace;
  children: ReactNode;
}) {
  const [store] = useState(() => createPlayerStore(trace));
  const { status, index, speed, reducedMotion } = useCtx(store);

  useEffect(() => {
    const query = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!query) return;
    const apply = () => store.dispatch({ type: "RM", on: query.matches });
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, [store]);

  const withKept = useEffectEvent((hash: string) => (keep ? writeParam(hash, ...keep) : hash));

  useEffect(() => {
    if (id === undefined) return;
    let shown = store.ctx().index;
    const stop = store.subscribe(() => {
      const { index } = store.ctx();
      if (index === shown) return;
      shown = index;
      const { pathname, search, hash } = window.location;
      window.history.replaceState(window.history.state, "", pathname + search + withKept(writeHash(hash, id, index)));
    });
    // Subscribed first, so a clamped deep link is written back.
    const linked = parseHash(window.location.hash, id, store.ctx().total);
    if (linked !== null) store.dispatch({ type: "SEEK", to: linked });
    return stop;
  }, [store, id]);

  useEffect(() => {
    if (status !== "playing" && status !== "stepping") return;
    const step = store.trace.steps[index];
    const move = stepMs?.[step.id] ?? moveDuration[primaryMove(step)];
    // In `stepping` this is the fallback for when no motion reports back first.
    const [type, ms] =
      status === "playing"
        ? (["TICK", dwell(step, speed, reducedMotion, move)] as const)
        : (["STEP_DONE", move / speed] as const);
    const timer = setTimeout(() => store.dispatch({ type }), ms);
    return () => clearTimeout(timer);
  }, [store, status, index, speed, reducedMotion, stepMs]);

  return <PlayerContext.Provider value={store}>{children}</PlayerContext.Provider>;
}

function actions(store: PlayerStore) {
  const send = store.dispatch;
  return {
    play: () => send({ type: "PLAY" }),
    pause: () => send({ type: "PAUSE" }),
    next: () => send({ type: "NEXT" }),
    prev: () => send({ type: "PREV" }),
    reset: () => send({ type: "RESET" }),
    seek: (n: number) => send({ type: "SEEK", to: n }),
    setSpeed: (s: Speed) => send({ type: "SPEED", to: s }),
  };
}

export function usePlayer() {
  const store = useStore();
  const { status, index, total, speed } = useCtx(store);
  return { status, index, total, speed, ...useMemo(() => actions(store), [store]) };
}

/** `select` must return a stable value (a slice of the state), or be given an `isEqual`. */
export function usePlayerState<T>(select: (s: SimState) => T, isEqual: (a: T, b: T) => boolean = Object.is): T {
  const store = useStore();
  const last = useRef<{ value: T }>(null);
  const read = () => {
    const value = select(store.sim());
    if (!last.current || !isEqual(last.current.value, value)) last.current = { value };
    return last.current.value;
  };
  return useSyncExternalStore(store.subscribe, read, read);
}

/** The loaded trace: title, phases, steps. */
export function useTrace(): Trace {
  return useStore().trace;
}

function useIndex(store: PlayerStore) {
  const read = () => store.ctx().index;
  return useSyncExternalStore(store.subscribe, read, read);
}

export function useStep(): Step | null {
  const store = useStore();
  const index = useIndex(store);
  return index < 0 ? null : store.trace.steps[index];
}

export function useFile(path: string): FileChange | undefined {
  return usePlayerState((s) => s.state.files[path]);
}

export function usePointer(name: string): string | null {
  return usePlayerState((s) => s.state.pointers[name] ?? null);
}

/**
 * Runs `run` when the player moves forward onto a step whose primary move is `move`; its resolve ends `stepping`.
 * Never called under reduced motion. `run` resolves (does not reject) when its signal aborts.
 */
export function useStepMotion(move: Move, run: (ctrl: MotionCtrl) => Promise<void>): void {
  const store = useStore();
  const index = useIndex(store);
  const start = useEffectEvent(run);

  useEffect(() => {
    const { status, reducedMotion, speed } = store.ctx();
    if (index < 0 || reducedMotion || (status !== "playing" && status !== "stepping")) return;
    if (primaryMove(store.trace.steps[index]) !== move) return;
    const abort = new AbortController();
    // The run starts in `playing` or `stepping`, so any `paused` seen here is a pause, index change or not.
    const stop = store.subscribe(() => {
      const now = store.ctx();
      if (now.reducedMotion || now.status === "paused") abort.abort();
    });
    void start({ signal: abort.signal, speed }).then(() => {
      stop(); // a finished run is not aborted by the pause its own STEP_DONE causes
      if (!abort.signal.aborted && store.ctx().index === index) store.dispatch({ type: "STEP_DONE" });
    });
    return () => {
      stop();
      abort.abort();
    };
  }, [store, index, move]);
}

/** onKeyDown for the player region; keys act only while focus is inside it. */
export function usePlayerKeys() {
  const store = useStore();
  return (event: KeyboardEvent) => {
    const command = playerKey(event);
    const target = event.target as HTMLElement;
    if (!command || event.defaultPrevented || target.closest("input, textarea, select, [contenteditable]")) return;
    // Space on a focused control presses that control.
    if (event.key === " " && target.closest("button, a, summary, [role=button], [role=radio], [role=switch], [role=tab]")) return;
    event.preventDefault();
    const { play, pause, next, prev, reset, seek, setSpeed } = actions(store);
    const run = {
      toggle: store.ctx().status === "playing" ? pause : play,
      next,
      prev,
      reset,
      last: () => seek(store.ctx().total - 1),
      speed1: () => setSpeed(1),
      speed2: () => setSpeed(2),
    };
    run[command]();
  };
}
