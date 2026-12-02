"use client";

// The secret, the database and the application, stacked. Only values change from step to step: the rows that changed
// take the accent, and a refused connection takes the fail colour.
import { useState } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { rotation, type Login, type Users } from "./scenes";

const WIDTH = 340;
const ink = "fill-ink font-mono text-[11px]";
const muted = "fill-muted-foreground font-mono text-[11px]";

type Line = { id: string; text: string; tone?: "live" | "fail" };

const named = (login: Login) => `${login.user === "app user" ? "app" : login.user}, ${login.password}`;
const verdict = (ok: boolean) => (ok ? "accepted" : "refused");

export function RotationStage() {
  const step = useStep();
  const [users, setUsers] = useState<Users>("single");
  const [stops, setStops] = useState(false);
  const index = step ? step.index + 1 : 0;
  const now = rotation(index, users);
  const before = rotation(Math.max(0, index - 1), users);
  const changed = (a: Login | null, b: Login | null) => (index && a?.password !== b?.password ? "live" : undefined);
  const database = Object.entries(now.database).map(([user, password]) => `${user}: ${password}`).join(", ");
  const doing = !stops || index < 2 ? "rotation: running" : index === 2 ? "rotation: stopped here, nothing more runs" : "rotation stopped: a person finishes by hand";

  const boxes: { title: string; lines: Line[] }[] = [
    {
      title: "Secret manager",
      lines: [
        { id: "current", text: `current: ${named(now.current)}`, tone: changed(now.current, before.current) },
        ...(now.pending ? [{ id: "pending", text: `pending: ${named(now.pending)}${now.tested ? ", test passed" : ""}`, tone: "live" as const }] : []),
        ...(now.previous ? [{ id: "previous", text: `previous: ${named(now.previous)}` }] : []),
      ],
    },
    {
      title: "Database accepts",
      lines: [{ id: "database", text: database, tone: index === 2 ? "live" : undefined }],
    },
    {
      title: "Application",
      lines: [
        { id: "new", text: `new connection: ${verdict(now.newAccepted)}`, tone: now.newAccepted ? undefined : "fail" },
        { id: "cached", text: `cached ${named(now.cached)}: ${verdict(now.cachedAccepted)}`, tone: now.cachedAccepted ? undefined : "fail" },
        { id: "open", text: "open connection: kept" },
      ],
    },
  ];

  const HEIGHTS = [86, 46, 86];
  const tops = HEIGHTS.map((_, i) => 20 + HEIGHTS.slice(0, i).reduce((sum, h) => sum + h + 10, 0));
  const height = tops[2] + HEIGHTS[2] + 1;
  const said = boxes.map((box) => `${box.title}: ${box.lines.map((l) => l.text).join("; ")}`).join(". ");

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col items-center gap-2">
      <Segmented label="Database users" variant="pills" value={users} onChange={(v) => setUsers(v as Users)} options={[{ value: "single", label: "Single user" }, { value: "alternating", label: "Alternating users" }]} />
      <Segmented label="Rotation" variant="pills" value={stops ? "stops" : "runs"} onChange={(v) => setStops(v === "stops")} options={[{ value: "runs", label: "Runs through" }, { value: "stops", label: "Stops after step 2" }]} />
      <Simulated />
      <svg viewBox={`0 0 ${WIDTH} ${height}`} className="block w-full" role="img" aria-label={`${doing}. ${said}.`}>
        <text data-row="rotation" x={1} y={12} className={muted}>{doing}</text>
        {boxes.map((box, b) => (
          <g key={box.title}>
            <rect x={0.5} y={tops[b] + 0.5} width={WIDTH - 1} height={HEIGHTS[b] - 1} rx={10} className="fill-plate stroke-edge" />
            <text x={10} y={tops[b] + 17} className={muted}>{box.title}</text>
            {box.lines.map((line, i) => (
              <g key={line.id}>
                {line.tone && <rect x={6} y={tops[b] + 24 + i * 19} width={WIDTH - 12} height={18} rx={5} className={line.tone === "fail" ? "fill-(--status-fail-bg) stroke-(--status-fail-text)" : "fill-(--accent-tint) stroke-accent"} />}
                <text data-row={line.id} x={10} y={tops[b] + 37 + i * 19} className={ink}>{line.text}</text>
              </g>
            ))}
          </g>
        ))}
      </svg>
    </div>
  );
}
