// The 2D view: the prototype's drawing (components/prototypes/delta-lake-teal-fill/Delta.dc.html:36-60,98-123),
// with five commit slots for the five captured versions.
import { bow } from "@/components/proto/thread/geometry";
import type { ComponentProps } from "react";
import type { DeltaModel } from "./model";
import { bandCount, bandFill, commitWords, fileWords, type Moment } from "./timeline";

export type ItemHandlers = (key: string) => Omit<ComponentProps<"g">, "children">;

const PITCH = 130;
const commitX = (version: number) => 24 + version * PITCH;
const t = "transition-[fill,fill-opacity,stroke,stroke-opacity,opacity] duration-(--d-fade) ease-hl";

export function Flat({ model, now, itemProps }: { model: DeltaModel; now: Moment; itemProps: ItemHandlers }) {
  // A file sits under the commit that added it.
  const files = model.files.map((f) => {
    const height = 22 + bandCount(f.records) * 17;
    return { file: f, x: commitX(f.addedAt) + 4, top: 392 - height, height };
  });

  return (
    <>
      <rect x={4} y={20} width={672} height={92} rx={30} fill="none" className="stroke-lo" />
      <text x={26} y={12} className="fill-muted-foreground text-mono-xs max-sm:text-[20px]">
        _delta_log/
      </text>
      <rect x={4} y={160} width={672} height={286} rx={30} fill="none" className="stroke-lo" />
      <text x={26} y={152} className="fill-muted-foreground text-mono-xs max-sm:text-[20px]">
        storage · delta-warehouse/
      </text>

      {model.commits.flatMap((c) =>
        [...c.adds.map((path) => [path, false] as const), ...c.removes.map((path) => [path, true] as const)].map(
          ([path, removes]) => {
            const to = files.find((f) => f.file.path === path)!;
            const cx = commitX(c.version) + 56;
            const fx = to.x + 52;
            const current = c.state === "current";
            const drawn = c.state === "future" ? 0 : now.commit(c).edges;
            return (
              <path
                key={`${c.version} ${path}`}
                data-edge={removes ? "remove" : "add"}
                d={`M${cx} 88 C${cx + bow(cx, fx)} 150 ${fx + bow(cx, fx)} ${to.top - 70} ${fx} ${to.top}`}
                fill="none"
                strokeDasharray={removes ? "3 5" : undefined}
                className={t}
                style={{
                  stroke: current ? (removes ? "var(--ink)" : "var(--accent)") : "var(--edge)",
                  strokeOpacity: drawn * (current ? 0.9 : 0.6),
                }}
              />
            );
          },
        ),
      )}

      {model.commits.map((c) => {
        const at = now.commit(c);
        const x = commitX(c.version);
        const current = c.state === "current";
        const done = c.state !== "future";
        return (
          <g
            key={c.name}
            role="button"
            tabIndex={0}
            aria-label={`commit v${c.version} ${c.operation}, ${commitWords(c.state, at.read)}`}
            data-commit={c.version}
            data-state={c.state}
            data-read={at.read || undefined}
            className={`cursor-pointer outline-none focus-visible:[&_rect]:stroke-focus ${t}`}
            style={{ opacity: done ? 0.3 + 0.7 * at.shown : 0.3 }}
            {...itemProps(c.name)}
          >
            <rect
              x={x}
              y={44}
              width={112}
              height={44}
              rx={22}
              strokeWidth={at.read ? 2 : 1}
              className={t}
              style={{
                fill: current ? "var(--accent)" : done ? "var(--accent-ramp-1)" : "var(--ground)",
                stroke: at.read ? "var(--state-read)" : current ? "var(--accent)" : done ? "var(--accent-strong)" : "var(--edge)",
              }}
            />
            <text
              x={x + 56}
              y={71}
              textAnchor="middle"
              className="text-mono-sm max-sm:text-[22px]"
              style={{ fill: current ? "var(--accent-soft)" : "var(--ink)" }}
            >
              <tspan>{c.pill.split(" ")[0]}</tspan>
              {/* A phone scales the drawing to half size: the version stays readable, the operation is in the table. */}
              <tspan className="max-sm:hidden">{c.pill.slice(c.pill.indexOf(" "))}</tspan>
            </text>
          </g>
        );
      })}

      {files.map(({ file, x, top, height }) => {
        const at = now.file(file);
        const gone = at.state === "tombstoned";
        const fresh = at.state === "fresh";
        const bands = bandCount(file.records);
        return (
          <g
            key={file.path}
            role="button"
            tabIndex={0}
            aria-label={`data file ${file.label}, ${fileWords(at.state, at.read, model)}`}
            data-file={file.label}
            data-state={at.state}
            data-read={at.read || undefined}
            className={`cursor-pointer outline-none focus-visible:[&>rect]:stroke-focus ${t}`}
            style={{ opacity: at.state === "future" ? 0.25 : at.arrival }}
            transform={`translate(0 ${(-40 * (1 - at.arrival)).toFixed(1)})`}
            {...itemProps(file.path)}
          >
            <rect
              x={x}
              y={top}
              width={104}
              height={height}
              rx={18}
              strokeWidth={at.read ? 2 : 1}
              strokeDasharray={gone ? "3 5" : undefined}
              className={`fill-ground ${t}`}
              style={{ stroke: at.read ? "var(--state-read)" : fresh ? "var(--accent)" : "var(--edge)" }}
            />
            {Array.from({ length: bands }, (_, b) => (
              <rect
                key={b}
                x={x + 10}
                y={top + 11 + b * 17}
                width={84}
                height={11}
                rx={5.5}
                className={t}
                style={{
                  fill: fresh ? "var(--accent)" : bandFill(b, bands),
                  fillOpacity: gone || at.state === "future" ? 0 : 0.95,
                }}
              />
            ))}
            <text x={x + 52} y={414} textAnchor="middle" className="fill-ink text-mono-xs max-sm:hidden">
              {file.label}
            </text>
            <text
              x={x + 52}
              y={430}
              textAnchor="middle"
              className={`text-mono-xs max-sm:text-[20px] ${fresh ? "fill-accent" : "fill-muted-foreground"}`}
            >
              {gone ? "removed" : `${file.records} rows`}
            </text>
          </g>
        );
      })}
    </>
  );
}
