"use client";

// Rows leaving the containers on top and landing in the containers below, one frame per player step. Labels sit at
// the top of a source and the bottom of a bin, so nothing that moves crosses one. Only a step forward moves (back,
// reset and seek snap, 09-motion); reduced motion shows the end state.
import { useSyncExternalStore } from "react";
import { StepControls } from "@/components/proto/controls/step-controls";
import { progress, useStepClock } from "@/components/proto/iceberg/iceberg-block/motion";
import { PlayerProvider, usePlayer, useStep } from "@/player/provider";
import { sceneTrace, type Frame, type Scene, type Zone } from "./scenes";
import { Simulated } from "@/components/proto/readouts/simulated";

type Box = Zone & { x: number; y: number; w: number; h: number };
type Point = { x: number; y: number };

const CHIP = { w: 34, h: 18, px: 38, py: 22 };
const HEAD = 24; // a source's name
const GUTTER = 40; // where rows travel
const GROUP = 20;
const SAMPLE = 4; // real rows shown in a source table
const PER_MARK = 10; // orders one moving mark stands for
/** One step's movement, shorter than the player's rest on a step. */
const MOVE = 1750;

const lines = (count: number, width: number) => Math.ceil(count / Math.max(1, Math.floor((width - 4) / CHIP.px)));
const inZone = (scene: Scene, frame: Frame, zone: string) => scene.items.filter((i) => frame.at[i.id] === zone).map((i) => i.id);

/** Containers across the width, all the same size. */
function across(zones: Zone[], width: number, max: number, y: number, h: number): Box[] {
  const gap = width < 500 ? 4 : 8;
  const w = Math.min(max, (width - gap * (zones.length - 1)) / zones.length);
  const left = (width - w * zones.length - gap * (zones.length - 1)) / 2;
  return zones.map((z, i) => ({ ...z, x: left + i * (w + gap), y, w, h }));
}

/** Where every container and every named row of `frame` sits. Sizes are fixed over the scene, so nothing jumps. */
export function place(scene: Scene, frame: Frame, width: number) {
  const table = scene.table !== undefined;
  const foot = table ? 56 : 24 + (scene.frames.some((f) => f.zones.some((z) => z.sub)) ? 16 : 0);
  const split = (f: Frame) => [f.zones.filter((z) => z.source), f.zones.filter((z) => !z.source)];
  const sourceWidth = table ? 360 : width;
  const tallest = (side: number, max: number) =>
    Math.max(
      1,
      ...scene.frames.flatMap((f) => {
        const boxes = across(split(f)[side], width, max, 0, 0);
        // Any frame may need room for any container's fullest moment.
        return boxes.map((b) => lines(Math.max(...scene.frames.map((g) => inZone(scene, g, b.id).length)), b.w));
      }),
    );
  const hasSource = split(scene.frames[0])[0].length > 0;
  const sourceHeight = !hasSource ? 0 : table ? HEAD + 18 * (SAMPLE + 2) + 8 : HEAD + tallest(0, sourceWidth) * CHIP.py + 8;
  const body = table ? 112 : Math.max(64, tallest(1, 168) * CHIP.py + 12);
  const [from, to] = split(frame);
  const top = hasSource ? sourceHeight + GUTTER : 0;
  const boxes = [...across(from, width, sourceWidth, 0, sourceHeight), ...across(to, width, 168, top, body + foot)];

  const at: Record<string, Point> = {};
  if (!table) {
    for (const b of boxes) {
      const ids = inZone(scene, frame, b.id);
      const perLine = Math.max(1, Math.floor((b.w - 4) / CHIP.px));
      const left = b.x + (b.w - Math.min(ids.length, perLine) * CHIP.px + CHIP.px - CHIP.w) / 2;
      ids.forEach((id, i) => {
        at[id] = { x: left + (i % perLine) * CHIP.px, y: b.y + (b.source ? HEAD : 8) + Math.floor(i / perLine) * CHIP.py };
      });
    }
  }
  return { boxes, at, body, height: top + body + foot + GROUP };
}

const mix = (a: Point, b: Point, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

function Container({ box, children }: { box: Box; children?: React.ReactNode }) {
  return (
    <>
      <rect
        x={box.x + 0.5}
        y={box.y + 0.5}
        width={box.w - 1}
        height={box.h - 1}
        rx={12}
        className={box.hot ? "fill-(--accent-tint) stroke-accent [stroke-width:1.5]" : "fill-plate stroke-edge"}
      />
      {children}
    </>
  );
}

/** A bin's footer, under a hairline: its name, then what it holds. */
function Foot({ box, body, count, hot }: { box: Box; body: number; count?: number; hot?: boolean }) {
  const x = box.x + box.w / 2;
  const y = box.y + body;
  // The full name where it fits: 11px mono is about 6.6 units a letter.
  const name = box.label.length * 6.8 < box.w ? box.label : (box.short ?? box.label);
  return (
    <>
      <line x1={box.x + 4} x2={box.x + box.w - 4} y1={y} y2={y} className="stroke-lo" />
      <text x={x} y={y + 15} textAnchor="middle" className="fill-muted-foreground font-mono text-[11px]">
        {name}
      </text>
      {box.sub && name !== box.label && (
        <text x={x} y={y + 31} textAnchor="middle" className="fill-muted-foreground font-mono text-[10px]">
          {box.sub.length * 6.2 < box.w ? box.sub : box.sub.split(",")[0]}
        </text>
      )}
      {count !== undefined && (
        <text x={x} y={y + 33} textAnchor="middle" className={`font-mono text-[13px] tabular-nums ${hot ? "fill-accent font-medium" : "fill-ink"}`}>
          {count}
        </text>
      )}
      {hot && (
        <text x={x} y={y + 49} textAnchor="middle" className="fill-accent font-mono text-[11px] font-medium">
          hot
        </text>
      )}
    </>
  );
}

type ViewProps = { scene: Scene; frame: Frame; width: number; clock: number };

/** Hundreds of rows: a table that empties, marks that carry groups of rows, and bins that fill. */
function Counted({ scene, frame, width, clock }: ViewProps) {
  const { boxes, body } = place(scene, frame, width);
  const { columns, rows } = scene.table!;
  const [table, ...bins] = boxes;
  const marked = new Set(frame.mark);
  const moving = clock < Infinity;
  const largest = Math.max(...scene.frames.flatMap((f) => f.zones.filter((z) => !z.source).map((z) => inZone(scene, f, z.id).length)));
  const tall = body - 20;

  const filled = bins.map((box) => {
    const ids = inZone(scene, frame, box.id);
    return { box, total: ids.length, mine: ids.filter((id) => marked.has(id)).length, marks: Math.ceil(ids.length / PER_MARK) };
  });
  const most = Math.max(1, ...filled.map((b) => b.marks));
  let left = rows.length - filled.reduce((n, b) => n + b.total, 0);
  const travelling: (Point & { key: string; on: boolean })[] = [];
  const states = filled.map(({ box, total, mine, marks }, b) => {
    const surface = box.y + body - (total / largest) * tall;
    const accent = mine ? Math.max(1, Math.round(mine / PER_MARK)) : 0;
    let gone = 0;
    let landed = 0;
    for (let k = 0; k < marks; k++) {
      const start = (k / most) * 900 + b * 20;
      const t = moving ? progress(clock, start, 650) : 1;
      if (!moving || clock > start) gone++;
      if (t >= 1) landed++;
      if (!moving || clock <= start || t >= 1) continue;
      // Down the empty gutter to the mouth of the bin, then down inside it.
      const exit = { x: table.x + table.w / 2, y: table.h + 5 };
      const mouth = { x: box.x + box.w / 2, y: box.y + 4 };
      const spot = t < 0.6 ? mix(exit, mouth, t / 0.6) : mix(mouth, { x: mouth.x, y: Math.max(mouth.y, surface - 8) }, (t - 0.6) / 0.4);
      travelling.push({ ...spot, key: `${box.id}-${k}`, on: k < accent });
    }
    left += total - (marks ? Math.round((total * gone) / marks) : 0);
    const here = marks ? Math.round((total * landed) / marks) : 0;
    return { box, here, mine: Math.min(mine, here), done: landed === marks };
  });

  // Real rows from the data: two of the highlighted ones and two others, in table order.
  const picks = [true, false]
    .flatMap((on) => rows.flatMap((_, i) => (marked.has(scene.items[i].id) === on ? [i] : [])).slice(0, SAMPLE / 2))
    .sort((a, b) => a - b);
  const share = left / rows.length;
  const shown = picks.filter((_, i) => share > 1 - (i + 1) / (SAMPLE + 1));
  const cell = (i: number) => table.x + 16 + i * (table.w / 2);

  return (
    <>
      <g data-box="table" data-rows={left}>
        <Container box={table}>
          <text x={table.x + 16} y={17} className="fill-ink font-mono text-[12px]">
            {table.label}
          </text>
          <text x={table.x + table.w - 16} y={17} textAnchor="end" className="fill-ink font-mono text-[12px] tabular-nums">
            {left} rows
          </text>
          <line x1={table.x + 4} x2={table.x + table.w - 4} y1={HEAD + 1} y2={HEAD + 1} className="stroke-lo" />
          {columns.map((c, i) => (
            <text key={c} x={cell(i)} y={HEAD + 15} className="fill-muted-foreground font-mono text-[11px]">
              {c}
            </text>
          ))}
          {picks.map((row, i) =>
            shown.includes(row) ? (
              <g key={row} data-row={rows[row].join(" ")}>
                {rows[row].map((value, c) => (
                  <text
                    key={c}
                    x={cell(c)}
                    y={HEAD + 33 + i * 18}
                    className={`font-mono text-[11px] ${marked.has(scene.items[row].id) ? "fill-accent" : "fill-ink"}`}
                  >
                    {value}
                  </text>
                ))}
              </g>
            ) : null,
          )}
          <text x={table.x + table.w / 2} y={HEAD + 33 + SAMPLE * 18} textAnchor="middle" className="fill-muted-foreground font-mono text-[11px]">
            {left ? `${shown.length ? "and " : ""}${left - shown.length} more rows` : "empty: every row is in a bucket"}
          </text>
        </Container>
      </g>
      {states.map(({ box, here, mine, done }) => {
        const hot = box.hot && done;
        const bar = (count: number) => (count / largest) * tall;
        return (
          <g key={box.id} data-box={box.id} data-rows={here} data-marked={mine} data-hot={hot ? "" : undefined}>
            <Container box={{ ...box, hot }}>
              {here > 0 && <rect x={box.x + 6} y={box.y + body - 4 - bar(here)} width={box.w - 12} height={bar(here)} rx={3} className="fill-(--mid)" />}
              {mine > 0 && <rect x={box.x + 6} y={box.y + body - 4 - bar(mine)} width={box.w - 12} height={bar(mine)} rx={3} className="fill-accent" />}
              <Foot box={box} body={body} count={here} hot={hot} />
            </Container>
          </g>
        );
      })}
      {travelling.map((m) => (
        <g key={m.key} transform={`translate(${m.x - 11} ${m.y - 4})`} aria-hidden="true">
          <rect width={22} height={9} rx={3} className={m.on ? "fill-accent" : "fill-edge"} />
          <line x1={5} x2={17} y1={4.5} y2={4.5} className="stroke-(--plate)" />
        </g>
      ))}
    </>
  );
}

/** A handful of named rows, each drawn and followed on its own. */
function Named({ scene, frame, width, clock, from }: ViewProps & { from?: Frame }) {
  const { boxes, at, body } = place(scene, frame, width);
  const before = from && place(scene, from, width);
  const marked = new Set(frame.mark);
  const moving = clock < Infinity;
  const source = boxes.find((b) => b.source);
  let movers = 0;

  return (
    <>
      {boxes.map((box) => (
        <g key={box.id} data-box={box.id}>
          <Container box={box}>
            {box.source ? (
              <text x={box.x + box.w / 2} y={box.y + 16} textAnchor="middle" className="fill-muted-foreground font-mono text-[11px]">
                {box.label.length * 6.8 < box.w ? box.label : (box.short ?? box.label)}
              </text>
            ) : (
              <Foot box={box} body={body} />
            )}
            {!moving && !inZone(scene, frame, box.id).length && (
              <text x={box.x + box.w / 2} y={box.y + (box.source ? HEAD + 14 : body / 2 + 4)} textAnchor="middle" className="fill-muted-foreground font-mono text-[10px]">
                empty
              </text>
            )}
          </Container>
        </g>
      ))}
      {scene.items.map((item) => {
        const end = at[item.id];
        if (!end) return null;
        const on = marked.has(item.id);
        let spot = end;
        let seen = 1;
        if (moving) {
          // A row new to the drawing leaves the source if there is one, else drops in from just above.
          const start = before?.at[item.id] ?? (source ? { x: source.x + source.w / 2 - CHIP.w / 2, y: source.y + HEAD } : { x: end.x, y: end.y - 6 });
          const arrives = !before?.at[item.id];
          // Only a row that changes container travels; one that stays snaps with its container (it was not rewritten).
          if (from?.at[item.id] !== frame.at[item.id]) {
            const t = progress(clock, movers++ * 90, 800);
            spot = mix(start, end, t);
            if (arrives && !source) seen = t;
          }
        }
        return (
          <g
            key={item.id}
            data-item={item.id}
            data-zone={frame.at[item.id]}
            data-mark={on ? "" : undefined}
            transform={`translate(${spot.x} ${spot.y})`}
            opacity={seen}
          >
            <rect width={CHIP.w} height={CHIP.h} rx={4} className={on ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"} />
            <text x={CHIP.w / 2} y={CHIP.h / 2 + 3.5} textAnchor="middle" className={`font-mono text-[10px] ${on ? "fill-accent" : "fill-ink"}`}>
              {item.label}
            </text>
          </g>
        );
      })}
    </>
  );
}

const narrowQuery = () => window.matchMedia?.("(max-width: 639px)");
const watchWidth = (changed: () => void) => {
  const query = narrowQuery();
  query?.addEventListener("change", changed);
  return () => query?.removeEventListener("change", changed);
};

/** The object the enclosing player steps: frame 0 before the first step. */
export function PlacementStage({ scene }: { scene: Scene }) {
  const step = useStep();
  const { speed } = usePlayer();
  const index = step ? step.index + 1 : 0;
  const clock = useStepClock(index, MOVE / speed) * speed;
  // Two drawing widths, close to the pixels they get, so 11px stays 11px on a phone.
  const width = useSyncExternalStore(watchWidth, () => narrowQuery()?.matches ?? false, () => false) ? 340 : 624;
  const frame = scene.frames[index];
  const { height } = place(scene, frame, width);
  const moving = clock < Infinity;
  const results = frame.zones.filter((z) => z.result);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[39rem] flex-col gap-2">
      {scene.simulated && <Simulated />}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="mx-auto block w-full"
        style={{ maxWidth: width }}
        role="img"
        data-moving={moving ? "" : undefined}
        aria-label={`${scene.name}: ${frame.title}. ${frame.zones.map((z) => z.label + (z.result ?? "")).join("; ")}.`}
      >
        {scene.table ? (
          <Counted scene={scene} frame={frame} width={width} clock={clock} />
        ) : (
          <Named scene={scene} frame={frame} width={width} clock={clock} from={scene.frames[index - 1]} />
        )}
        {frame.group && (
          <text x={width / 2} y={height - 6} textAnchor="middle" className="fill-muted-foreground font-mono text-[11px]">
            {frame.group}
          </text>
        )}
      </svg>
      {/* The result is the effect: it appears once the rows have arrived, and its room is kept meanwhile. */}
      {scene.table && (
        <ul className={`flex min-h-10 flex-col items-center font-mono text-mono-sm text-ink ${moving ? "invisible" : ""}`}>
          {results.map((z) => (
            <li key={z.id} className={z.hot ? "text-accent" : undefined}>
              {z.label}
              {z.result}
            </li>
          ))}
        </ul>
      )}
      <p className="text-center text-mono-sm text-muted-foreground">{scene.note}</p>
    </div>
  );
}

function Caption({ scene }: { scene: Scene }) {
  const step = useStep();
  const frame = scene.frames[step ? step.index + 1 : 0];
  return (
    <div aria-live="polite" aria-atomic="true" className="mx-auto flex min-h-18 w-full max-w-[39rem] flex-col gap-1">
      <h3 className="text-name">{frame.title}</h3>
      <p className="text-body text-muted-foreground">{frame.text}</p>
    </div>
  );
}

/** A scene with its own controls, for an illustration inside the text. */
export function PlacementFlow({ scene }: { scene: Scene }) {
  const id = `flow-${scene.id}`;
  return (
    <figure aria-label={scene.name} className="mt-4 flex min-w-0 flex-col gap-3 rounded-(--r-lg) border border-lo p-3 sm:p-4 [&_h3]:mt-0 [&_p]:mt-0">
      <PlayerProvider trace={sceneTrace(scene)}>
        <StepControls playerId={id} showSpeed={false} />
        <Caption scene={scene} />
        <div id={id}>
          <PlacementStage scene={scene} />
        </div>
      </PlayerProvider>
    </figure>
  );
}
