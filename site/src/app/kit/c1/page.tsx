"use client";

// Lab route for C1. ?state=default|sorted|condensed presets the card for the parity run.
import { useSyncExternalStore } from "react";
import { TableCard, type TableCardProps } from "@/components/proto/tables/table-card";
import entry from "@/lab/entries/c1";
import { LabFrame } from "@/lab/lab-frame";
import fixture from "../../../../tests/fixtures/lab/c1.json";

const base = { ...(fixture as TableCardProps), selectable: true, defaultSelected: "ord_4841" };
const states: Record<string, Partial<TableCardProps>> = {
  default: {},
  sorted: { defaultSort: { key: "customer_id", dir: 1 } },
  condensed: { density: "cond", defaultSort: { key: "customer_id", dir: 1 } },
};

// The page is a static export, so the query is only known in the browser.
const noSubscribe = () => () => {};
const readState = () => new URLSearchParams(window.location.search).get("state");

export default function C1Page() {
  const query = useSyncExternalStore(noSubscribe, readState, () => null);
  const state = query && query in states ? query : null;

  return (
    <LabFrame entry={entry} hint="Click a column header to sort or a row to select it; row arrival motion is not in this lab yet.">
      <div data-parity-state={state ?? undefined} className="mt-8 max-w-197">
        {/* The key remounts the card, so its starting sort and density apply after hydration. */}
        <TableCard key={state ?? "default"} {...base} {...states[state ?? "default"]} />
      </div>
    </LabFrame>
  );
}
