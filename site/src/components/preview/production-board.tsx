"use client";

// The production architecture board (R5, R6): hover or focus a service to read its job; click or tap keeps it.
import { useState } from "react";
import type { TopicArch } from "@/content/arch/types";
import { ArchMap } from "./arch-map";

function Drawing({ topic, narrow }: { topic: TopicArch; narrow: boolean }) {
  const [over, setOver] = useState<string | null>(null);
  const [kept, setKept] = useState<string | null>(null);
  const read = over ?? kept;
  const node = topic.nodes.find((n) => n.id === read);
  return (
    <>
      <ArchMap
        topic={topic}
        narrow={narrow}
        read={read}
        node={(n) => ({
          "aria-label": `${n.name}, ${n.role}`,
          "aria-pressed": kept === n.id,
          "data-brand": read === n.id ? "on" : undefined,
          onPointerEnter: () => setOver(n.id),
          onPointerLeave: () => setOver(null),
          onFocus: () => setOver(n.id),
          onBlur: () => setOver(null),
          onClick: () => setKept(kept === n.id ? null : n.id),
          onKeyDown: (event) => {
            if (event.key !== "Escape" || !read) return;
            // Inside the deck's dialog, the first Escape only clears the reading.
            event.preventDefault();
            setOver(null);
            setKept(null);
          },
        })}
      />
      {/* Sticks to the bottom of the screen, so a tapped node high on a phone still shows its job. */}
      <p role="status" className={`mt-2 min-h-18 bg-ground px-2 py-2 text-body ${node ? "sticky bottom-0" : ""}`}>
        {node ? (
          <>
            <span className="text-name">{node.name}.</span> {node.job}
          </>
        ) : (
          <span className="text-muted-foreground">Point at or tap a service to read its job.</span>
        )}
      </p>
    </>
  );
}

export function ProductionBoard({ topic }: { topic: TopicArch }) {
  // No side padding on the container: the wide drawing needs the whole 972 px of the deck column.
  return (
    <div className="@container pt-2">
      {topic.scale && <p className="mb-4 max-w-2xl px-2 text-body">{topic.scale}</p>}
      <div data-testid="board-wide" className="hidden @min-[972px]:block">
        <Drawing topic={topic} narrow={false} />
      </div>
      <div data-testid="board-narrow" className="@min-[972px]:hidden">
        <Drawing topic={topic} narrow />
      </div>
    </div>
  );
}
