// The 3D and eye level views: the same commits, files and references as two slabs under the Iceberg block's
// camera (iceberg-block/projection.ts). World: x along the versions, z up from storage to the log.
import { bow } from "@/components/proto/thread/geometry";
import { Box, mix } from "@/components/proto/iceberg/iceberg-block/box";
import { type Angles, camera, curve, dot, project, type Vec } from "@/components/proto/iceberg/iceberg-block/projection";
import type { ItemHandlers } from "./flat";
import type { DeltaModel } from "./model";
import { bandCount, bandFill, commitWords, fileWords, type Moment } from "./timeline";

const SLAB = 18;
const LOG = 200;
const BAND = 12;
const PITCH = 16;
const slotX = (version: number) => -240 + version * 120;
const fileTop = (records: number) => SLAB + bandCount(records) * PITCH;

export function Solid({ model, now, angles, itemProps }: { model: DeltaModel; now: Moment; angles: Angles; itemProps: ItemHandlers }) {
  // The Iceberg camera, centred and scaled for two slabs 600 wide instead of five 240 wide.
  const cam = { ...camera({ ...angles, ex: 1 }), zc: 110, scale: 1.05 };
  const at = (x: number, y: number, z: number) => project(cam, x, y, z).map((n) => n.toFixed(1));
  const nearest = <T,>(items: T[], x: (item: T) => number) => [...items].sort((a, b) => dot([x(a), 0, 0], cam.v) - dot([x(b), 0, 0], cam.v));
  const slabEdge = mix("var(--accent)", 34, "var(--ground)");

  const slab = (z: number, name: string) => (
    <g data-layer={name}>
      <Box
        cam={cam}
        x={[-300, 300]}
        y={[-50, 50]}
        z={[z, z + SLAB]}
        top={mix("var(--accent)", 8, "var(--ground)")}
        side={mix("var(--accent)", 14, "var(--ground)")}
        edge={slabEdge}
      />
    </g>
  );
  const name = ([x, y]: string[], text: string, dx = 0) => {
    return (
      <text x={x} y={y} dx={dx} className="pointer-events-none fill-muted-foreground font-mono text-mono-sm max-sm:text-[22px]">
        {text}
      </text>
    );
  };

  return (
    <>
      {slab(0, "storage · delta-warehouse/")}
      {nearest(model.files, (f) => slotX(f.addedAt)).map((file) => {
        const look = now.file(file);
        const x = slotX(file.addedAt);
        const lift = (1 - look.arrival) * 40;
        const gone = look.state === "tombstoned";
        const bands = bandCount(file.records);
        const [lx, ly] = at(x, -50, -18);
        return (
          <g
            key={file.path}
            role="button"
            tabIndex={0}
            aria-label={`data file ${file.label}, ${fileWords(look.state, look.read, model)}`}
            data-file={file.label}
            data-state={look.state}
            data-read={look.read || undefined}
            className="cursor-pointer outline-none focus-visible:[&_polygon]:stroke-focus"
            opacity={(look.state === "future" ? 0.25 : look.arrival).toFixed(2)}
            {...itemProps(file.path)}
          >
            {Array.from({ length: bands }, (_, b) => {
              // Bottom up, so a higher band covers the one below.
              const z = SLAB + b * PITCH + lift;
              const colour = look.state === "fresh" ? "var(--accent)" : bandFill(bands - 1 - b, bands);
              const hollow = gone || look.state === "future";
              return (
                <Box
                  key={b}
                  cam={cam}
                  x={[x - 36, x + 36]}
                  y={[-28, 28]}
                  z={[z, z + BAND]}
                  top={hollow ? "var(--ground)" : colour}
                  side={hollow ? "var(--ground)" : colour}
                  edge={look.read ? "var(--state-read)" : look.state === "fresh" ? "var(--accent)" : "var(--edge)"}
                  width={look.read ? 2 : 1}
                  dashed={gone}
                />
              );
            })}
            <text x={lx} y={ly} textAnchor="middle" className="fill-ink font-mono text-mono-xs max-sm:hidden">
              {file.label}
            </text>
            <text
              x={lx}
              y={Number(ly) + 16}
              textAnchor="middle"
              className={`font-mono text-mono-xs max-sm:text-[16px] ${look.state === "fresh" ? "fill-accent" : "fill-muted-foreground"}`}
            >
              {gone ? "removed" : `${file.records} rows`}
            </text>
          </g>
        );
      })}

      {model.commits.flatMap((c) =>
        [...c.adds.map((path) => [path, false] as const), ...c.removes.map((path) => [path, true] as const)].map(
          ([path, removes]) => {
            const file = model.files.find((f) => f.path === path)!;
            const from: Vec = [slotX(c.version), 0, LOG];
            const to: Vec = [slotX(file.addedAt), 0, fileTop(file.records)];
            const [p, q, r, s] = curve(from, to).map((point) => at(...point).map(Number));
            const side = bow(p[0], s[0]);
            const [a, b, d, e] = [p, [q[0] + side, q[1]], [r[0] + side, r[1]], s].map((point) => point.join(" "));
            const current = c.state === "current";
            const drawn = c.state === "future" ? 0 : now.commit(c).edges;
            return (
              <path
                key={`${c.version} ${path}`}
                data-edge={removes ? "remove" : "add"}
                d={`M${a} C${b} ${d} ${e}`}
                fill="none"
                strokeDasharray={removes ? "3 5" : undefined}
                style={{
                  stroke: current ? (removes ? "var(--ink)" : "var(--accent)") : "var(--edge)",
                  strokeOpacity: drawn * (current ? 0.9 : 0.6),
                }}
              />
            );
          },
        ),
      )}

      {slab(LOG, "_delta_log/")}
      {nearest(model.commits, (c) => slotX(c.version)).map((c) => {
        const look = now.commit(c);
        const x = slotX(c.version);
        const current = c.state === "current";
        const done = c.state !== "future";
        const colour = current ? "var(--accent)" : done ? "var(--accent-ramp-2)" : "var(--ground)";
        const z = LOG + SLAB + (1 - look.shown) * 40;
        const [lx, ly] = at(x, 0, z + 46);
        return (
          <g
            key={c.name}
            role="button"
            tabIndex={0}
            aria-label={`commit v${c.version} ${c.operation}, ${commitWords(c.state, look.read)}`}
            data-commit={c.version}
            data-state={c.state}
            data-read={look.read || undefined}
            className="cursor-pointer outline-none focus-visible:[&_polygon]:stroke-focus"
            opacity={(done ? 0.3 + 0.7 * look.shown : 0.3).toFixed(2)}
            {...itemProps(c.name)}
          >
            <Box
              cam={cam}
              x={[x - 46, x + 46]}
              y={[-28, 28]}
              z={[z, z + 14]}
              top={colour}
              side={colour}
              edge={look.read ? "var(--state-read)" : done ? "var(--accent-strong)" : "var(--edge)"}
              width={look.read ? 2 : 1}
            />
            <text x={lx} y={ly} textAnchor="middle" className="fill-ink font-mono text-mono-sm max-sm:text-[22px]">
              <tspan>{c.pill.split(" ")[0]}</tspan>
              <tspan className="max-sm:hidden">{c.pill.slice(c.pill.indexOf(" "))}</tspan>
            </text>
          </g>
        );
      })}
      {/* The v0 slot holds no file, so the storage name has the space under it. */}
      {name(at(-300, -50, -90), "storage/", -50)}
      {name(at(-300, 50, LOG + 100), "_delta_log/")}
    </>
  );
}
