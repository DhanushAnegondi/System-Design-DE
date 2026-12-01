// The facts panel (Iceberg Table Inside Out.html:120-138, 464-472).
import { CodeBlock } from "@/components/proto/cards/code-block";
import { Chip } from "@/components/proto/readouts/chip";
import type { Operation, panelModel } from "./model";

const DOT: Record<Operation, string> = {
  idle: "bg-(--state-idle)",
  read: "bg-(--state-read)",
  write: "bg-(--state-write)",
  maint: "bg-edge",
};

const heading = "px-1 font-mono text-mono-xs text-muted-foreground";

export function Panel({ op, title, sql, chips, snapshots, next, log }: ReturnType<typeof panelModel>) {
  return (
    <aside
      aria-live="polite"
      aria-label="Table facts"
      // Scrolls inside a fixed-height stage, so it takes keyboard focus.
      tabIndex={0}
      className="flex min-w-0 max-w-[430px] flex-[1_1_360px] flex-col gap-4 rounded-xl border border-lo px-5 py-6 outline-none focus-visible:border-focus lg:min-h-0 lg:gap-3 lg:overflow-y-auto lg:py-4"
    >
      <div className="flex flex-col gap-2 px-1">
        <span className="inline-flex items-center gap-2 font-mono text-mono-xs text-muted-foreground">
          <i aria-hidden="true" className={`size-2 rounded-full ${DOT[op]}`} />
          {op}
        </span>
        <h3 className="min-h-6 text-h2">{title}</h3>
      </div>
      {sql && <CodeBlock lang="sql" code={sql} />}
      <div className="flex flex-wrap gap-2 px-1">
        {chips.map(([label, value]) => (
          <Chip key={label} label={label} value={value} />
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <h4 className={heading}>snapshots</h4>
        <div className="overflow-x-auto rounded-md border border-mid">
          <table className="w-full border-collapse font-mono text-mono-sm tabular-nums">
            <thead>
              <tr>
                {["snapshot", "operation", "files", "records"].map((column, i) => (
                  <th key={column} className={`h-7 px-3 text-mono-xs font-normal text-muted-foreground ${i > 1 ? "text-right" : "text-left"}`}>
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {snapshots.length === 0 && (
                <tr>
                  <td colSpan={4} className="h-7 border-t border-lo px-3 text-muted-foreground lg:h-6">
                    no snapshot yet
                  </td>
                </tr>
              )}
              {snapshots.map((row) => (
                <tr
                  key={row.id}
                  data-state={row.state || undefined}
                  className={row.state === "cur" ? "bg-row-current" : row.state === "expired" ? "text-muted-foreground line-through" : ""}
                >
                  {[row.id, row.operation, row.files, row.records].map((cell, i) => (
                    <td key={i} className={`h-7 whitespace-nowrap border-t border-lo px-3 lg:h-6 ${i > 1 ? "text-right" : "text-left"}`}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <h4 className={heading}>what just happened</h4>
        <ul aria-label="What just happened" className="flex min-h-32 flex-col gap-2 px-1 font-mono text-mono-sm">
          {next && <li className="text-muted-foreground">{`Nothing yet. Next: ${next}.`}</li>}
          {log.map((entry, i) => (
            <li key={entry.id} className={`flex gap-2 ${i ? "text-muted-foreground" : ""}`}>
              <i aria-hidden="true" className={`mt-1 size-2 shrink-0 rounded-full ${DOT[entry.op]}`} />
              <span>{entry.text}</span>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
