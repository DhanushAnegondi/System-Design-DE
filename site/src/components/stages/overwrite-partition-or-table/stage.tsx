"use client";

// The catalog's pointer above, the table's two versions below it. The pointer is the one thing that moves.
// One column, so the same drawing fits a phone.
import { useStep } from "@/player/provider";
import { after, before, counted, days, scene, type Row } from "./scenes";

const WIDTH = 340;
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";
const accented = "fill-accent font-mono text-[11px] font-medium";
const TOPS = { old: 58, new: 164 };

function Version({ name, rows, held, y, open }: { name: string; rows: Row[]; held: boolean; y: number; open?: boolean }) {
  return (
    <g data-version={name} transform={`translate(40 ${y})`}>
      <rect width={290} height={92} rx={8} strokeDasharray={open ? "4 3" : undefined} className={held ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"} />
      <text x={10} y={18} className={muted}>{name}</text>
      {days(rows).map((d, i) => <text key={d.day} x={10} y={40 + i * 18} className={ink}>{`${d.day}: ${d["sensor and readings"]}`}</text>)}
    </g>
  );
}

export function OverwriteStage() {
  const step = useStep();
  const { pointer, added, said } = scene.frames[step ? step.index + 1 : 0];
  const read = pointer === "old" ? before : after;
  const reader = `a reader sees ${counted(read)}`;
  const end = TOPS[pointer] + 46;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[32rem] flex-col gap-2">
      <svg viewBox={`0 0 ${WIDTH} 306`} className="mx-auto block w-full" role="img" aria-label={`Catalog points at the ${pointer} table version, ${reader}.${said ? ` ${said}.` : ""}`}>
        <rect x={0.5} y={8} width={150} height={28} rx={8} className="fill-plate stroke-edge" />
        <text x={12} y={26} className={ink}>catalog pointer</text>
        <g data-pointer={pointer}>
          <path d={`M14 36C2 ${36 + end / 3} 6 ${end} 38 ${end}`} className="fill-none stroke-accent" strokeWidth={2} />
          <path d={`M40 ${end}l-8 -5v10Z`} className="fill-accent" />
        </g>
        <Version name="old table version" rows={before} held={pointer === "old"} y={TOPS.old} />
        {added ? (
          <Version name="new table version" rows={after} held={pointer === "new"} y={TOPS.new} open={pointer === "old"} />
        ) : (
          <text x={185} y={TOPS.new + 50} textAnchor="middle" className={muted}>no new version yet</text>
        )}
        <text data-reader="" x={WIDTH / 2} y={278} textAnchor="middle" className={ink}>{reader}</text>
        {said && <text data-said="" x={WIDTH / 2} y={298} textAnchor="middle" className={accented}>{said}</text>}
      </svg>
    </div>
  );
}
