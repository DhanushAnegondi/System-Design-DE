"use client";

// Lab route for C2. ?state=view|pills shows that control alone for the parity run.
import { useState, useSyncExternalStore } from "react";
import { Segmented, type SegmentedProps } from "@/components/proto/controls/segmented";
import entry from "@/lab/entries/c2";
import { LabFrame } from "@/lab/lab-frame";
import fixture from "../../../../tests/fixtures/lab/c2.json";

type Spec = Pick<SegmentedProps, "label" | "options" | "value" | "variant"> & { toggle?: string };
const specs = fixture as Record<string, Spec>;
const parityStates = ["view", "pills"];

// The page is a static export, so the query is only known in the browser.
const noSubscribe = () => () => {};
const readState = () => new URLSearchParams(window.location.search).get("state");

function Specimen({ spec, disabled }: { spec: Spec; disabled?: boolean }) {
  const [value, setValue] = useState(spec.value);
  const [pressed, setPressed] = useState(false);
  return (
    <Segmented
      label={disabled ? `${spec.label}, disabled` : spec.label}
      variant={spec.variant}
      options={spec.options}
      value={value}
      onChange={setValue}
      disabled={disabled}
      toggle={spec.toggle ? { label: spec.toggle, pressed, onChange: setPressed } : undefined}
    />
  );
}

export default function C2Page() {
  const query = useSyncExternalStore(noSubscribe, readState, () => null);
  const state = query && parityStates.includes(query) ? query : null;

  return (
    <LabFrame entry={entry} hint="Click an option to select it; the last row shows the disabled state.">
      <div data-parity-state={state ?? undefined} className="mt-8 flex flex-col items-start gap-8">
        {Object.entries(specs)
          .filter(([name]) => !state || name === state)
          .map(([name, spec]) => (
            <Specimen key={name} spec={spec} />
          ))}
        {!state && <Specimen spec={specs.pills} disabled />}
      </div>
    </LabFrame>
  );
}
