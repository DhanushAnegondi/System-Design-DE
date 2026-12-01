"use client";

import { useSyncExternalStore } from "react";
import { PillButton } from "@/components/proto/controls/pill-button";

// The one theme control of the lab pages. The head script (components/page/theme-script.tsx) applies the
// stored choice before paint; this reads data-theme back and writes both. As in the prototype, the pill
// names the theme a click gives.
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

const current = () => (document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light");

export function ThemePill() {
  const theme = useSyncExternalStore(subscribe, current, () => "light");
  const next = theme === "dark" ? "light" : "dark";
  return (
    <PillButton
      aria-label={`Switch to ${next} theme`}
      onClick={() => {
        document.documentElement.setAttribute("data-theme", next);
        try {
          localStorage.setItem("theme", next);
        } catch {
          // Storage blocked: the choice lasts for this page only.
        }
      }}
    >
      {next}
    </PillButton>
  );
}
