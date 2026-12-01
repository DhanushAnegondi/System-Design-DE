"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import "./boards.css";

const options = [{ value: "static", label: "Static" }, { value: "interactive", label: "Interactive" }];
const viewChange = "board-view-change";

function subscribe(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener(viewChange, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(viewChange, onChange);
  };
}

function readView() {
  return new URLSearchParams(window.location.search).get("view") === "interactive" ? "interactive" : "static";
}

export function writeView(view: string) {
  if (view === readView()) return;
  const url = new URL(window.location.href);
  if (view === "interactive") url.searchParams.set("view", view);
  else url.searchParams.delete("view");
  window.history.pushState(null, "", url);
  window.dispatchEvent(new Event(viewChange));
}

export type BoardViewProps = { staticView: ReactNode; interactiveView: ReactNode };

export function BoardView({ staticView, interactiveView }: BoardViewProps) {
  const view = useSyncExternalStore(subscribe, readView, () => "static");
  return (
    <div className="sd-board-view">
      <Segmented variant="text" label="View" options={options} value={view} onChange={writeView} />
      <div data-board-view="static" hidden={view !== "static"}>{staticView}</div>
      <div data-board-view="interactive" hidden={view !== "interactive"}>{interactiveView}</div>
    </div>
  );
}
