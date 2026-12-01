"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { PillButton } from "@/components/proto/controls/pill-button";
import "./boards.css";

type DeckEntry = { id: string; label: string; caption: string; content: ReactNode };
export type BoardDeckProps = { label: string; boards: readonly [DeckEntry, ...DeckEntry[]] };

export function BoardDeck({ label, boards }: BoardDeckProps) {
  const prefix = useId();
  const [activeId, setActiveId] = useState(boards[0].id);
  const [expanded, setExpanded] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const current = Math.max(0, boards.findIndex(({ id }) => id === activeId));
  const selected = boards[current];
  const tabId = (id: string) => `${prefix}-${id}`;
  const panelId = (id: string) => `${tabId(id)}-panel`;

  function moveTab(event: KeyboardEvent<HTMLDivElement>) {
    const steps = { ArrowLeft: -1, ArrowRight: 1 };
    const step = steps[event.key as keyof typeof steps];
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    let next: number;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = boards.length - 1;
    else if (step) next = (current + step + boards.length) % boards.length;
    else return;
    event.preventDefault();
    setActiveId(boards[next].id);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next].focus();
  }

  return (
    <section className="sd-board-deck" aria-label={label}>
      <div className="sd-board-toolbar">
        <div role="tablist" aria-label={label} className="sd-board-tabs" onKeyDown={moveTab}>
          {boards.map(({ id, label: tab }) => (
            <button
              type="button" role="tab" key={id} id={tabId(id)} aria-controls={panelId(id)}
              aria-selected={selected.id === id} tabIndex={selected.id === id ? 0 : -1}
              onClick={() => setActiveId(id)}
            >
              {tab}
            </button>
          ))}
        </div>
        <div className="sd-board-actions">
          {boards.length > 1 && (
            <>
              <PillButton aria-label="Previous board" disabled={current === 0} onClick={() => setActiveId(boards[current - 1].id)}>Previous</PillButton>
              <PillButton aria-label="Next board" disabled={current === boards.length - 1} onClick={() => setActiveId(boards[current + 1].id)}>Next</PillButton>
            </>
          )}
          <PillButton onClick={() => { setExpanded(true); dialog.current?.showModal(); }}>Open board large</PillButton>
        </div>
      </div>
      {boards.map((board) => (
        <div key={board.id} id={panelId(board.id)} role="tabpanel" aria-labelledby={tabId(board.id)} hidden={board !== selected} tabIndex={0}>
          {board === selected && <>
            {board.content}
            <p className="sd-board-caption">{board.caption}</p>
          </>}
        </div>
      ))}
      <dialog ref={dialog} className="sd-board-dialog" aria-label={selected.label} onClose={() => setExpanded(false)}>
        <div className="sd-board-dialogBar">
          <PillButton onClick={() => dialog.current?.close()}>Close</PillButton>
        </div>
        {expanded && selected.content}
      </dialog>
    </section>
  );
}
