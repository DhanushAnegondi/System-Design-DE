"use client";

// Zones wait on the top row and drop into the join as they arrive; the report under it shows what the chosen rule
// has published. The only movement is an arriving zone, so nothing here reads as a connector.
import { useState, type CSSProperties } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import { useStepClock } from "@/components/proto/iceberg/iceberg-block/motion";
import { Simulated } from "@/components/proto/readouts/simulated";
import { usePlayer, useStep } from "@/player/provider";
import { arrivedBy, capture, list, reportAt, TIMES, ZONES, type Rule } from "./scenes";
import "../kafka-partitions-offsets-groups/activity.css";

const MOVE = 1100;
const WIDTH = 340;
const TILE = 76;
const WAITING = 24; // top of the "on the way" row
const JOINED = 104; // top of the join row
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";
const RULES: { value: Rule; label: string }[] = [
  { value: "wait_for_all", label: "Wait for all" },
  { value: "partial_at_deadline", label: "Partial at deadline" },
  { value: "first_one", label: "First one" },
];

const x = (i: number) => 8 + i * (TILE + 7);

export function FanInStage() {
  const step = useStep();
  const { speed } = usePlayer();
  const [rule, setRule] = useState<Rule>("partial_at_deadline");
  const index = step ? step.index + 1 : 0;
  // Only a step forward moves; the clock is Infinity at rest and under reduced motion.
  const moving = useStepClock(index, MOVE / speed) < Infinity;
  const time = TIMES[index];
  const arrived = arrivedBy(time);
  const before = index ? arrivedBy(TIMES[index - 1]) : [];
  const report = reportAt(rule, time);
  const changed = report !== null && report.at > (index ? TIMES[index - 1] : "");
  const state = report ? `${report.complete ? "complete" : "partial"}` : "";
  const said = report
    ? `${report.rides} rides, ${report.zones} of ${ZONES.length} zones, ${state}${report.missing.length ? `, ${list(report.missing)} missing` : ""}`
    : "not published";
  const waiting = time >= capture.deadline ? `${capture.deadline} has passed, still waiting` : "waiting";
  // The join has already run, so a zone that turns up later is not in the report.
  const ignored = rule === "first_one" && arrived.length > 1;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col items-center gap-2">
      <Segmented label="The join rule" variant="pills" value={rule} onChange={(v) => setRule(v as Rule)} options={RULES} />
      <svg viewBox={`0 0 ${WIDTH} 236`} className="mx-auto block w-full" role="img" data-moving={moving ? "" : undefined} aria-label={`${time}. Arrived: ${arrived.length ? list(arrived) : "no zone"}. City report: ${said}.`}>
        <text x={8} y={14} className={muted}>{`clock ${time}`}</text>
        <text x={WIDTH - 8} y={14} textAnchor="end" className={muted}>{`due ${capture.deadline}`}</text>
        <rect x={0} y={JOINED - 8} width={WIDTH} height={66} rx={10} className="fill-plate" />
        {/* Under the tiles, so an arriving one never passes over the words. */}
        <text x={8} y={JOINED + 54} className={muted}>join: what has arrived</text>
        {ZONES.map((zone, i) => {
          const here = arrived.includes(zone);
          const drops = here && !before.includes(zone) && moving;
          return (
            <g key={`${zone}-${index}`}>
              {!here && <text x={x(i) + TILE / 2} y={WAITING + 36} textAnchor="middle" className={muted}>{`at ${capture.arrivals[zone]}`}</text>}
              <g
                data-arrived={here ? zone : undefined}
                className={drops ? "k-move" : undefined}
                style={drops ? ({ "--from": `translate(0px, ${WAITING - JOINED}px)`, animationDuration: `${MOVE / speed}ms` } as CSSProperties) : undefined}
              >
                <rect x={x(i)} y={here ? JOINED : WAITING} width={TILE} height={here ? 40 : 22} rx={8} className={here && !before.includes(zone) ? "fill-(--accent-tint) stroke-accent" : "fill-ground stroke-edge"} />
                <text x={x(i) + TILE / 2} y={(here ? JOINED : WAITING) + 15} textAnchor="middle" className={ink}>{zone}</text>
                {here && <text x={x(i) + TILE / 2} y={JOINED + 31} textAnchor="middle" className={muted}>{`${capture.rides[zone]} rides`}</text>}
              </g>
            </g>
          );
        })}
        <g data-report={said} key={`${rule}-${said}`} className={moving && changed ? "k-late" : undefined} style={moving && changed ? { animationDelay: `${MOVE / speed}ms` } : undefined}>
          <rect x={30} y={164} width={WIDTH - 60} height={70} rx={10} className={changed ? "fill-(--accent-tint) stroke-accent" : "fill-ground stroke-edge"} />
          <text x={WIDTH / 2} y={180} textAnchor="middle" className={muted}>city report</text>
          <text x={WIDTH / 2} y={200} textAnchor="middle" className="fill-ink font-mono text-[15px] font-medium">
            {report ? `${report.rides} rides` : "no number yet"}
          </text>
          <text x={WIDTH / 2} y={215} textAnchor="middle" className={ink}>
            {report ? `${report.zones} of ${ZONES.length} zones, ${state}` : waiting}
          </text>
          {report && report.missing.length > 0 && (
            <text x={WIDTH / 2} y={229} textAnchor="middle" className={muted}>
              {ignored ? "later zones are not added" : `missing: ${list(report.missing)}`}
            </text>
          )}
        </g>
      </svg>
      <Simulated />
    </div>
  );
}
