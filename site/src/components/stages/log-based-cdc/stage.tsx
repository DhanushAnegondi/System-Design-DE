"use client";

// Top: the slot, with the WAL it holds as a bar on a log scale from 1 KiB to 128 MiB and the 64 MiB cap marked.
// Middle: the pgoutput messages the consumer decoded at this step, or the rows a snapshot copied. Bottom: each order's
// status at the source and in the sink table, which changes only when the merge commits a batch. Nothing moves at rest.
import { useStep } from "@/player/provider";
import { CAP, KEYS, short, START, STEPS, type Line, type Moment } from "./scenes";

const WIDTH = 360;
const HEIGHT = 336;
const BAR = { x: 8, y: 44, w: 344, h: 8 };
const LOG_MIN = 10; // 2^10 = 1 KiB
const LOG_MAX = 27; // 2^27 = 128 MiB
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";
const GRID = { y: 270, label: 8, x: 58, col: 60 };
const LINE = { y: 114, h: 17 };

/** Where a byte count sits on the bar. */
export function barX(value: number) {
  const exp = Math.min(LOG_MAX, Math.max(LOG_MIN, Math.log2(Math.max(1, value))));
  return BAR.x + ((exp - LOG_MIN) / (LOG_MAX - LOG_MIN)) * BAR.w;
}

function SlotPanel({ moment }: { moment: Moment }) {
  const { slot, slotNote } = moment;
  const fill = slot && slot.retained_bytes != null ? barX(slot.retained_bytes) - BAR.x : 0;
  return (
    <g data-slot>
      <text x={8} y={16} className={ink}>{`slot orders_slot${slot ? ` · ${slot.wal_status}` : ""}`}</text>
      <text data-slot-note x={8} y={34} className={muted}>{slotNote}</text>
      <rect x={BAR.x} y={BAR.y} width={BAR.w} height={BAR.h} rx={3} className="fill-plate stroke-edge" />
      {fill > 0 && <rect data-retained x={BAR.x} y={BAR.y} width={fill} height={BAR.h} rx={3} className="fill-accent motion-safe:transition-[width] motion-safe:duration-500" />}
      <rect x={barX(CAP) - 1} y={BAR.y - 4} width={2} height={BAR.h + 8} className="fill-ink" />
      <text x={BAR.x} y={BAR.y + 22} className={muted}>1 KiB</text>
      <text x={barX(1024 * 1024)} y={BAR.y + 22} textAnchor="middle" className={muted}>1 MiB</text>
      <text x={barX(CAP)} y={BAR.y + 22} textAnchor="end" className={muted}>64 MiB cap</text>
    </g>
  );
}

function Messages({ lines }: { lines: readonly Line[] }) {
  const copy = lines.some((l) => l.kind === "copy");
  const heading = copy ? "rows the snapshot copied" : lines.length && lines[0].kind !== "none" ? "pgoutput messages decoded this step" : "no message this step";
  return (
    <g data-records>
      <text x={8} y={94} className={muted}>{heading}</text>
      {lines.length > 0 && <rect x={4} y={LINE.y - 13} width={WIDTH - 8} height={lines.length * LINE.h + 8} rx={4} className="fill-plate stroke-edge" />}
      {lines.map((l, i) => (
        <text key={`${i}-${l.text}`} data-record={l.kind} x={10} y={LINE.y + 2 + i * LINE.h} className={ink}>
          {l.kind !== "copy" && l.kind !== "none" && <tspan className="fill-accent font-semibold">{l.kind}</tspan>}
          <tspan dx={l.kind === "copy" || l.kind === "none" ? 0 : 8} data-detail>{l.text}</tspan>
        </text>
      ))}
    </g>
  );
}

function Tables({ moment }: { moment: Moment }) {
  const rows: [string, Record<string, string>][] = [
    ["source", moment.source],
    [moment.sinkBatch ? `sink b${moment.sinkBatch}` : "sink", moment.sink],
  ];
  return (
    <g data-tables>
      {KEYS.map((key, i) => (
        <text key={key} x={GRID.x + i * GRID.col + GRID.col / 2} y={GRID.y - 16} textAnchor="middle" className={muted}>{short(key)}</text>
      ))}
      {rows.map(([label, values], r) => (
        <g key={label} data-row={r === 0 ? "source" : "sink"}>
          <text x={GRID.label} y={GRID.y + 12 + r * 30} className={muted}>{label}</text>
          {KEYS.map((key, i) => {
            const value = values[key] ?? "";
            return (
              <g key={key} data-cell={value}>
                <rect x={GRID.x + i * GRID.col + 1} y={GRID.y - 4 + r * 30} width={GRID.col - 2} height={24} rx={4} className={value === "deleted" ? "fill-plate stroke-ink" : "fill-plate stroke-edge"} />
                <text x={GRID.x + i * GRID.col + GRID.col / 2} y={GRID.y + 12 + r * 30} textAnchor="middle" className={value ? ink : muted}>{value || "–"}</text>
              </g>
            );
          })}
        </g>
      ))}
    </g>
  );
}

export function CdcStage() {
  const step = useStep();
  const moment = step ? STEPS[step.index].moment : START;
  const said = [
    moment.slot ? `slot ${moment.slot.wal_status}, ${moment.slotNote}` : moment.slotNote,
    ...moment.lines.map((l) => (l.kind === "copy" || l.kind === "none" ? l.text : `${l.kind} ${l.text}`)),
    `source: ${KEYS.map((k) => `${short(k)} ${moment.source[k] ?? "none"}`).join(", ")}`,
    `sink: ${KEYS.map((k) => `${short(k)} ${moment.sink[k] ?? "none"}`).join(", ")}`,
  ].join(". ");
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col items-center gap-2">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block w-full" role="img" aria-label={`${said}.`}>
        <SlotPanel moment={moment} />
        <Messages lines={moment.lines} />
        <Tables moment={moment} />
      </svg>
    </div>
  );
}
