// Bus matrix (Kimball), ported from the atlas: facts down, the dimensions they join across, a mark per join and a count
// where one dimension is joined by several keys. Everything is derived from the foreign keys.
import { Fragment, useState } from "react";
import type { SBox, SLinkDef } from "./boxes";
import type { SchemaModel } from "./model";
import { ModIcon, modStyle } from "./module-mark";

/** A technical name that may break after an underscore, never inside a word. */
const Tech = ({ id }: { id: string }) => <>{id.split("_").map((w, i, a) => (i < a.length - 1 ? <Fragment key={i}>{w}_<wbr /></Fragment> : w))}</>;
const Dot = () => <i className="sx-bm-dot" aria-hidden="true" />;

export function BusMatrix({ boxes, links, modules, onOpen, maxHeight }: { boxes: SBox[]; links: SLinkDef[]; modules: SchemaModel["modules"]; onOpen(fact: string): void; maxHeight?: number }) {
  const [hover, setHover] = useState<string | null>(null);
  const facts = boxes.filter((b) => b.layer === "fact");
  const keys = new Map(links.filter((l) => facts.some((f) => f.id === l.source)).map((l) => [l.id, l.cols.length]));
  const dims = boxes.filter((b) => b.layer === "dim" && facts.some((f) => keys.has(`${f.id}>${b.id}`)));
  const groups = [{ id: "", name: "Core" }, ...modules].map((m) => ({ ...m, facts: facts.filter((f) => (f.module ?? "") === m.id) })).filter((g) => g.facts.length);
  const hot = (dim: string) => (hover && keys.has(`${hover}>${dim}`)) || undefined;
  return (
    <div className="sx-bm" role="region" aria-label="Bus matrix: every fact against the dimensions it joins" tabIndex={0} style={maxHeight ? { maxHeight } : undefined}>
      <table className="sx-bm-table">
        <thead>
          <tr>
            <th scope="col" className="sx-bm-corner"><span className="sx-bm-plain">Facts</span><span className="sx-bm-sub">{facts.length} rows, {dims.length} dimensions</span></th>
            {dims.map((d) => (
              <th key={d.id} scope="col" className="sx-bm-dim" data-hot={hot(d.id)} title={`${d.label} (${d.id})`}>
                <span className="sx-bm-plain">{d.label}</span>
                <span className="sx-bm-tech"><Tech id={d.id} /></span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <Fragment key={g.id}>
              <tr className="sx-bm-group" style={modStyle(g.id)}>
                <th scope="rowgroup" colSpan={dims.length + 1}><span className="sx-bm-gl"><Dot />{g.id && <ModIcon id={g.id} />}<span className="sx-bm-gname">{g.name}</span><span className="sx-bm-n">{g.facts.length} {g.facts.length === 1 ? "fact" : "facts"}</span></span></th>
              </tr>
              {g.facts.map((f) => (
                <tr key={f.id} className="sx-bm-row" style={modStyle(f.module)} data-hot={hover === f.id || undefined} onMouseEnter={() => setHover(f.id)} onMouseLeave={() => setHover(null)} onClick={() => onOpen(f.id)}>
                  <th scope="row" className="sx-bm-fact">
                    <button type="button" className="sx-bm-open" aria-label={`${f.label} (${f.id}). Show it in the diagram.`} onFocus={() => setHover(f.id)} onBlur={() => setHover(null)}>
                      <span className="sx-bm-plain">{f.label}</span>
                      <span className="sx-bm-tech"><Tech id={f.id} /></span>
                    </button>
                  </th>
                  {dims.map((d) => {
                    const n = keys.get(`${f.id}>${d.id}`);
                    return (
                      <td key={d.id} className="sx-bm-cell" data-hot={hot(d.id)}>
                        {n ? (
                          <span className="sx-bm-mark" role="img" data-fact={f.id} data-dim={d.id} data-keys={n} aria-label={`${f.label} joins ${d.label}${n > 1 ? ` on ${n} keys` : ""}`}>
                            <Dot />{n > 1 ? `${n} keys` : ""}
                          </span>
                        ) : null}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
