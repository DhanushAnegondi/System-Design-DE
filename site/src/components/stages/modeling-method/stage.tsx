"use client";

// One step of the method on the bike-share model: the tables it decides stay lit, beside what it writes down.
import { threadPath } from "@/components/proto/thread/geometry";
import { useStep } from "@/player/provider";
import { DIMENSIONS, FACTS, joins, STEPS, type Table } from "./steps";
import "./method.css";

const WIDTH = 340;
const BOX = { w: 130, h: 34 };
const places: Record<Table, [number, number]> = {
  fct_ride: [0, 58], fct_bike_repair: [0, 164],
  dim_date: [210, 4], dim_member: [210, 66], dim_station: [210, 128], dim_bike: [210, 190],
};

export function MethodStage() {
  const current = useStep();
  const index = current ? STEPS.findIndex((_, i) => `s${i + 1}` === current.id) : -1;
  const step = STEPS[index];
  const lit = (t: Table) => step?.lit.includes(t) ?? false;
  const matrix = step?.shown.some((t) => DIMENSIONS.includes(t));
  const tables = [...FACTS, ...DIMENSIONS].filter((t) => step?.shown.includes(t));

  return (
    <div className="method-stage" data-method-stage>
      <svg viewBox={`-1 0 ${WIDTH + 2} 228`} role="img" aria-label="Bike-share tables decided so far">
        {matrix && joins.map(({ fact, dimension }) => {
          const from = { x: places[fact][0] + BOX.w, y: places[fact][1] + BOX.h / 2 };
          const to = { x: places[dimension][0], y: places[dimension][1] + BOX.h / 2 };
          return <path key={`${fact} ${dimension}`} className="join" data-dim={!(lit(fact) && lit(dimension)) || undefined} d={threadPath(from, to, to.y, "x")} />;
        })}
        {tables.map((table) => {
          const [x, y] = places[table];
          return (
            <g key={table} className="table" data-fact={FACTS.includes(table) || undefined} data-dim={!lit(table) || undefined}>
              <rect x={x} y={y} width={BOX.w} height={BOX.h} rx={6} />
              <text x={x + BOX.w / 2} y={y + BOX.h / 2 + 4} textAnchor="middle">{table}</text>
            </g>
          );
        })}
        {!tables.length && <text className="empty" x={WIDTH / 2} y={114} textAnchor="middle">No tables yet</text>}
      </svg>
      {step && (
        <dl>
          {step.notes.map(([what, written]) => (
            <div key={what}>
              <dt>{what}</dt>
              <dd>{written}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
