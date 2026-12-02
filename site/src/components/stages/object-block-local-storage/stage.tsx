"use client";

// The same three stores for whichever event is chosen below: kept, gone, or decided by a setting. Rows keep their
// place, so a change is seen where it happens; nothing moves.
import { BrandIcon } from "@/components/icons/brand-icon";
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { HAPPENINGS, STORES } from "./scenes";

export function ServerStage() {
  const step = useStep();
  const happening = step ? HAPPENINGS[step.index] : null;
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-2xl flex-col gap-3 max-sm:gap-2">
      <Simulated />
      <p className="m-0! min-h-6 text-center font-mono text-mono-sm text-muted-foreground">
        {happening ? `${happening.title}. What is left?` : "Pick an event below: Reboot, Stop or Terminate."}
      </p>
      <ul className="m-0! grid list-none! pl-0!">
        {STORES.map((store, i) => {
          const [state, why] = happening?.fates[i] ?? ["pick an event", ""];
          return (
            <li key={store.name} data-store={store.name} className="border-t border-divider py-3 max-sm:py-2">
              <p className="m-0! flex flex-wrap items-center gap-x-2 text-name">
                <BrandIcon name={store.icon} size={20} />
                <span>{store.name}</span>
                <span className="font-mono text-mono-sm text-muted-foreground">{store.kind}</span>
                {/* Struck through and muted when gone, so the state does not rest on colour. */}
                <span data-state="" className={`ml-auto font-mono text-mono-sm ${state === "gone" ? "text-muted-foreground line-through" : ""}`}>{state}</span>
              </p>
              <p data-why="" className="mt-1! mb-0! min-h-12 text-body text-muted-foreground max-sm:leading-snug">{why}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
