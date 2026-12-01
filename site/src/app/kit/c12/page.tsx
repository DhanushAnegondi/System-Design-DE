"use client";

// Lab route for C12. ?state=json|sql shows one block for the parity run.
import { useSyncExternalStore } from "react";
import { CodeBlock, type Emphasis } from "@/components/proto/cards/code-block";
import entry from "@/lab/entries/c12";
import { LabFrame } from "@/lab/lab-frame";
import fixture from "../../../../tests/fixtures/lab/c12.json";

type Spec = { lang: "sql" | "json"; source: string; caption: string; code: string; emphasis?: Emphasis[] };
const specs = fixture as Record<string, Spec>;

// The page is a static export, so the query is only known in the browser.
const noSubscribe = () => () => {};
const readState = () => new URLSearchParams(window.location.search).get("state");

export default function C12Page() {
  const query = useSyncExternalStore(noSubscribe, readState, () => null);
  const state = query && Object.hasOwn(specs, query) ? query : null;

  return (
    <LabFrame entry={entry} hint="Scroll a block sideways to read its long lines.">
      <div data-parity-state={state ?? undefined} className="flex flex-1 flex-col items-center justify-center gap-6 py-6">
        {Object.entries(specs)
          .filter(([name]) => !state || name === state)
          .map(([name, { source, ...block }]) => (
            // The prototype's block sits in a 390 px card.
            <div key={name} className="w-full max-w-96">
              <CodeBlock {...block} />
              <p className="px-1 pt-1 font-mono text-mono-xs break-all text-muted-foreground">{source}</p>
            </div>
          ))}
      </div>
    </LabFrame>
  );
}
