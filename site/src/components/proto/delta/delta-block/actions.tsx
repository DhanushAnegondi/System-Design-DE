// The prototype's lower half: the log file name, its actions as a table, and the tombstone note
// (Delta.dc.html:62-76,124-131). A remove in the captured log carries no row count, so its cell shows a dash.
import type { Commit, DeltaModel } from "./model";

const cell = "h-8 border-t border-lo px-1.5";

function rowsOf(commit: Commit, model: DeltaModel) {
  return commit.actions.map((action) => {
    const kind = Object.keys(action)[0];
    const file = action.add ?? action.remove;
    const data = file && model.files.find((f) => f.path.endsWith(file.path));
    return {
      kind,
      path: data ? data.label : kind === "commitInfo" ? `operation: ${commit.operation}` : "",
      records: action.add ? String(data?.records) : action.remove ? "-" : "",
      dataChange: file?.dataChange === undefined ? "" : String(file.dataChange),
    };
  });
}

export function Actions({ model }: { model: DeltaModel }) {
  const { shown } = model;
  return (
    <aside
      aria-live="polite"
      aria-label="Commit actions"
      // Scrolls inside a fixed-height stage, so it takes keyboard focus.
      tabIndex={0}
      className="flex min-w-0 max-w-[430px] flex-[1_1_360px] flex-col gap-3 rounded-xl border border-lo px-4 py-5 outline-none focus-visible:border-focus lg:min-h-0 lg:overflow-y-auto"
    >
      <div className="flex flex-col gap-1 px-1 font-mono text-mono-sm text-muted-foreground wrap-anywhere">
        <span className="text-ink">{shown ? `_delta_log/${shown.name}` : "_delta_log/ is empty"}</span>
        {shown && <span>{`${shown.operation} · ${shown.mode}`}</span>}
      </div>
      {shown && (
        <div className="overflow-x-auto rounded-md border border-mid">
          <table aria-label="Actions in this commit" className="w-full border-collapse font-mono text-mono-xs tabular-nums">
            <thead>
              <tr className="text-muted-foreground">
                {["action", "path", "numRecords", "dataChange"].map((column) => (
                  <th key={column} className="h-8 px-1.5 text-left font-normal">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rowsOf(shown, model).map((row, i) => (
                <tr key={i}>
                  <td className={`${cell} ${row.kind === "add" ? "text-accent" : "text-muted-foreground"}`}>{row.kind}</td>
                  <td className={cell}>{row.path}</td>
                  <td className={`${cell} text-right`}>{row.records}</td>
                  <td className={`${cell} text-muted-foreground`}>{row.dataChange}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="px-1 font-mono text-mono-xs text-muted-foreground">
        A removed file leaves the current snapshot. Its bytes stay until VACUUM deletes it after the retention period (7
        days by default).
      </p>
    </aside>
  );
}
