"use client";

// One captured check at a time: the command's columns, each station's age, and what the two limits say.
import { useStep } from "@/player/provider";
import { check, hhmm, KEYS, minutes, output, verdict } from "./scenes";

export function StallStage() {
  const step = useStep();
  const key = step ? KEYS[step.index] : undefined;
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[32rem] flex-col items-center gap-3">
      {key ? (
        <>
          <p className="font-mono text-mono-sm">checked at {hhmm(check(key).at)}</p>
          <pre data-output="" className="w-full rounded-md bg-plate p-3 font-mono text-[11px] leading-5 whitespace-pre-wrap">{output(key)}</pre>
          <ul className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4">
            {check(key).stations.map((s) => (
              <li key={s.station_id} className={`rounded-md border px-2 py-1 text-center font-mono text-mono-sm ${s.silent ? "border-accent bg-(--accent-tint)" : "border-edge bg-plate"}`}>
                <span className="block text-ink">{s.station_id}</span>
                {s.age_s === null ? "no event in table" : `${minutes(s.age_s)} old`}
                <span className="block text-muted-foreground">{s.silent ? "silent" : "fine"}</span>
              </li>
            ))}
          </ul>
          <p data-said="" className="text-center font-mono text-mono-sm font-medium text-accent">{verdict(key)}</p>
        </>
      ) : (
        <p className="text-center text-body text-muted-foreground">Nothing checked yet.</p>
      )}
    </div>
  );
}
