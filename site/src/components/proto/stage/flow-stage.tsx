"use client";

// The default stage of a topic with no object of its own: the flow diagram, lit by the walkthrough's step,
// beside the table that changes (`children`, which reads the same step). Step data: loadStage (./load.ts).
import type { ReactNode } from "react";
import { ArchitectureView } from "@/diagrams/architecture/render";
import type { ArchitectureData } from "@/diagrams/architecture/types";
import { useStep } from "@/player/provider";

export function FlowStage({ data, children }: { data: ArchitectureData; children: ReactNode }) {
  const step = useStep();
  const accented = step ? data.steps?.[step.id] : [];
  const drawing = (vertical: boolean) => (
    <ArchitectureView data={data} accented={accented} vertical={vertical} label="Data flow" />
  );
  // shortcut: drawn twice and switched by CSS, so nothing jumps on load; fits two or three columns of nodes.
  // A wider flow needs its own breakpoint (as architecture-interactive's useMedia does).
  return (
    <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
      <div className="min-w-0 sm:hidden">{drawing(true)}</div>
      <div className="hidden min-w-0 sm:block">{drawing(false)}</div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
