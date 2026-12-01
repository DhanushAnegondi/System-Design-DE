"use client";

import { useCallback, useState } from "react";
import { flushSync } from "react-dom";
import { writeView } from "@/components/boards/view";

// One name per data-section id (10 sections 3.1 and 3.2). The title block (head, prompt) is not listed.
export const SECTION_NAMES: Record<string, string> = {
  need: "Why it exists",
  walk: "Walkthrough",
  req: "Requirements",
  arch: "Architecture and data flow",
  flow: "How it connects",
  model: "Data model",
  transform: "Transformation",
  size: "Sizing",
  quality: "Quality checks",
  checks: "Checks you can run",
  observe: "Observability",
  resilience: "Failure modes",
  scale: "Curveball",
  prod: "At production scale",
  practice: "Practice",
  made: "How this was made",
  sources: "Deep dive",
};

// An incident page reads in the order of a runbook, so its jump list names what each section is for.
export const INCIDENT_NAMES: Record<string, string> = {
  req: "Hold first",
  size: "How much",
  arch: "Where it breaks",
  model: "First look",
  quality: "Find the cause",
  resilience: "Repair and prove",
  scale: "Stop it recurring",
  practice: "Practice",
  sources: "Deep dive",
};

// Looked up on click: a variant switch remounts the walkthrough. No hash link, because the player keeps its step there.
function go(id: string) {
  const block = document.querySelector<HTMLElement>(`[data-section="${id}"]`);
  if (!block) return;
  // A section in the view that is not showing: bring that view up first, so there is something to scroll to.
  const panel = block.closest<HTMLElement>("[data-board-view][hidden]");
  if (panel) flushSync(() => writeView(panel.dataset.boardView!));
  // A concept's stage sits inside the labelled walkthrough: go to that, so the controls are in view.
  const section = block.closest<HTMLElement>("section[aria-label]") ?? block;
  // A block with no heading of its own (the size table) starts at the heading above it.
  let target: Element = section;
  if (!section.querySelector("h2, h3")) {
    let above = section.previousElementSibling;
    while (above && !/^H[23]$/.test(above.tagName) && !above.hasAttribute("data-section")) above = above.previousElementSibling;
    if (above && /^H[23]$/.test(above.tagName)) target = above;
  }
  target.setAttribute("tabindex", "-1");
  target.scrollIntoView();
  (target as HTMLElement).focus({ preventScroll: true });
}

/** The page's sections, read from its data-section blocks, in page order. */
export function Contents({ names = SECTION_NAMES }: { names?: Record<string, string> }) {
  const [ids, setIds] = useState<string[]>([]);
  const read = useCallback(
    (nav: HTMLElement | null) => {
      const blocks = nav?.closest("main")?.querySelectorAll<HTMLElement>("[data-section]");
      if (blocks) setIds([...new Set([...blocks].map((b) => b.dataset.section!))].filter((id) => id in names));
    },
    [names],
  );

  return (
    <nav ref={read} aria-label="Contents" className="mt-6 min-h-6">
      <ul className="flex! list-none! flex-wrap gap-x-4 pl-0!">
        {ids.map((id) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => go(id)}
              className="min-h-6 cursor-pointer text-mono-md font-mono text-muted-foreground underline-offset-4 hover:text-ink hover:underline focus-visible:outline-1 focus-visible:outline-offset-3 focus-visible:outline-focus"
            >
              {names[id]}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
