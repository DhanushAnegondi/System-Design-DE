"use client";

// The same four products for whichever question is chosen below: how each would find the answer and what it touches.
// Rows keep their place, so a change is seen where it happens; nothing moves.
import { BrandIcon } from "@/components/icons/brand-icon";
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { QUESTIONS, STORES } from "./scenes";

export function StoresStage() {
  const step = useStep();
  const question = step ? QUESTIONS[step.index] : null;
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-3 max-sm:gap-2">
      <Simulated />
      {/* Room for the longest line, so the drawing holds its height from question to question. */}
      <p data-assumed="" className="min-h-12 text-center font-mono text-mono-sm text-muted-foreground">
        {question ? question.assumed : "Pick a question below: Sell, Session, Event page or Report."}
      </p>
      <ul className="m-0! grid list-none! gap-x-6 pl-0! sm:grid-cols-2">
        {STORES.map((store, i) => {
          const [how, touches] = question?.answers[i] ?? ["", ""];
          return (
            <li key={store.name} data-store={store.name} className="border-t border-divider py-2 max-sm:py-1 max-sm:leading-snug">
              <p className="m-0! flex flex-wrap items-center gap-x-2 text-name">
                <BrandIcon name={store.icon} size={20} />
                <span className="min-w-0">{store.name}</span>
                <span className="ml-auto font-mono text-mono-sm text-muted-foreground">{store.shape}</span>
              </p>
              <p data-how="" className="mt-1! mb-0! text-body max-sm:mt-0! max-sm:leading-snug sm:min-h-12">{how}</p>
              <p data-touches="" className="m-0! text-body text-muted-foreground max-sm:leading-snug sm:min-h-12">{touches}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
