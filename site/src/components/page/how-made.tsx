import type { Trace } from "@/player/types";

/** The script that turned the capture into a page's own numbers. */
export type Derived = { script: string; command: string };

/** The "How this was made" section: the commands that rebuild what the page shows, and nothing else. */
export function HowMade({ trace, evidence, derived }: { trace: Trace; evidence: "captured" | "docs"; derived?: Derived }) {
  // A docs page names no run of its own, whatever the trace holds; only a script it calls `derived`.
  const commands = [...new Set([evidence === "captured" ? trace.captured.command : undefined, derived?.command])].filter((c) => c !== undefined);

  return (
    <>
      <h2>How this was made</h2>
      {commands.length ? (
        commands.map((command) => (
          <p key={command} className="font-mono text-mono-md">
            <code>{command}</code>
          </p>
        ))
      ) : (
        <p>Sources are under Deep dive.</p>
      )}
    </>
  );
}
