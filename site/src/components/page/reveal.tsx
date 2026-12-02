import type { ReactNode } from "react";

// data-reveal and data-practice-question are what scripts/check_site.py counts.
export function Reveal({ question, label = "Show answer", children }: { question?: ReactNode; label?: string; children: ReactNode }) {
  return (
    <div data-reveal data-practice-question={question ? true : undefined} className="mt-3">
      {question ? <div className="text-name">{question}</div> : null}
      <details className={question ? "group mt-3" : "group"}>
        <summary>
          <span className="group-open:hidden">{label}</span>
          <span className="hidden group-open:inline">{label.replace(/^Show/, "Hide")}</span>
        </summary>
        {children}
      </details>
    </div>
  );
}
