"use client";

// The key map above, the account's versions below, the incoming fact last. Lines are key references, not data flows.
// One column, so the same drawing fits a phone.
import { threadPath } from "@/components/proto/thread/geometry";
import { useStep } from "@/player/provider";
import { accountId, scene } from "./scenes";

const WIDTH = 340;
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";
const box = "fill-plate stroke-edge";
const lit = "fill-(--accent-tint) stroke-accent";

function Row({ y, left, right, on, name }: { y: number; left: string; right: string; on?: boolean; name: "map" | "version" }) {
  return (
    <g {...{ [`data-${name}`]: "" }} transform={`translate(20 ${y})`}>
      <rect width={300} height={24} rx={6} className={on ? lit : box} />
      <text x={10} y={16} className={ink}>{left}</text>
      <text x={290} y={16} textAnchor="end" className={ink}>{right}</text>
    </g>
  );
}

export function KeyStage() {
  const step = useStep();
  const frame = scene.frames[step ? step.index + 1 : 0];
  const { map, versions, fact, writer } = frame;
  const at = versions.findIndex((v) => v.key === fact?.key);
  const said = [
    ...map.map((m) => `${m} maps to account ${accountId}`),
    ...versions.map((v) => `row ${v.key} ${v.country} ${v.span}`),
    ...(fact ? [`${fact.what}: ${fact.got}`] : []),
  ].join(", ");

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[32rem] flex-col gap-2">
      <svg viewBox={`0 0 ${WIDTH} 268`} className="mx-auto block w-full" role="img" aria-label={`${writer}. ${said || "Both tables are empty."}`}>
        <text x={WIDTH / 2} y={14} textAnchor="middle" className={ink}>{map.length ? writer : "nothing loaded yet"}</text>
        <text x={20} y={36} className={muted}>key_map: source key to account ID</text>
        {map.map((m, i) => <Row key={m} name="map" y={44 + i * 28} left={m} right={`account ${accountId}`} />)}
        {map.length > 0 && <path d={threadPath({ x: 262, y: 40 + map.length * 28 }, { x: 292, y: 148 }, 292, "y")} className="fill-none stroke-muted-foreground" strokeWidth={1.5} />}
        <text x={20} y={142} className={muted}>dim_account: one row per version</text>
        {versions.map((v, i) => <Row key={v.key} name="version" y={150 + i * 28} left={`row ${v.key} ${v.country}`} right={v.span} on={i === at} />)}
        {fact && (
          <>
            {/* Down the right margin, so it never passes behind the other version row. */}
            {at >= 0 && <path d={`M320 ${162 + at * 28}C339 ${162 + at * 28} 339 246 320 246`} className="fill-none stroke-accent" strokeWidth={1.5} />}
            <g data-fact="" transform="translate(20 232)">
              <rect width={300} height={28} rx={6} className={lit} />
              <text x={10} y={18} className={ink}>{fact.what}</text>
              <text x={290} y={18} textAnchor="end" className={ink}>{fact.got}</text>
            </g>
          </>
        )}
      </svg>
    </div>
  );
}
