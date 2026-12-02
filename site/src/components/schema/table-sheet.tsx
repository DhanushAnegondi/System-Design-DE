// The table detail sheet, adapted from the atlas (components/tables/TableDetail.tsx): grain, columns, sample rows.
// A side sheet on a desktop, a bottom sheet on a phone. Used by the explorer and by the worksheet's object list.
import { Dialog } from "@base-ui/react/dialog";
import type { ReactNode } from "react";
import { labelOf, type SchemaTable } from "./model";
import "./table-sheet.css";

export function TableSheet({ table: t, onClose, actions }: { table: SchemaTable; onClose(): void; actions?: ReactNode }) {
  const scd = t.columns.some((c) => c.scd !== undefined);
  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="td-back" />
        <Dialog.Popup className="td-sheet">
          <div className="td-head">
            <div>
              <Dialog.Title className="td-title">{labelOf(t)}</Dialog.Title>
              <code className="td-tech">{t.name}</code>
            </div>
            {actions}
            <Dialog.Close className="td-x" aria-label="Close">
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
            </Dialog.Close>
          </div>
          <div className="td-body">
            <dl className="td-facts">
              {t.grain && <div className="td-wide"><dt>Grain</dt><dd>{t.grain}</dd></div>}
              <div><dt>Kind</dt><dd>{t.kind}</dd></div>
              <div><dt>Columns</dt><dd>{t.columns.length}</dd></div>
              <div><dt>Rows</dt><dd>{t.rowCount.toLocaleString("en-US")}</dd></div>
            </dl>
            <h5 className="td-h">Columns</h5>
            <div className="td-scroll" tabIndex={0} role="region" aria-label={`Column list of ${t.name}`}>
              <table aria-label={`Columns of ${t.name}`}>
                <thead><tr><th>Column</th><th>Type</th><th>Keys</th>{scd && <th>SCD</th>}</tr></thead>
                <tbody>
                  {t.columns.map((c) => (
                    <tr key={c.name}>
                      <td><code>{c.name}</code>{c.references && <span className="td-link">joins {c.references}</span>}</td>
                      <td className="td-type">{c.type}</td>
                      <td>{c.keys.map((k) => <span key={k} className="sx-badge" data-k={k}>{k}</span>)}</td>
                      {scd && <td className="td-value">{c.scd !== undefined ? `Type ${c.scd}` : ""}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {t.sampleRows.length > 0 && (
              <>
                <h5 className="td-h">Sample rows</h5>
                <div className="td-scroll" tabIndex={0} role="region" aria-label={`Sample of ${t.name}`}>
                  <table aria-label={`Sample rows of ${t.name}`}>
                    <thead><tr>{t.columns.map((c) => <th key={c.name}>{c.name}</th>)}</tr></thead>
                    <tbody>
                      {t.sampleRows.map((row, i) => (
                        <tr key={i}>{row.map((v, j) => <td key={j} className="td-value">{v === null ? "NULL" : String(v)}</td>)}</tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
