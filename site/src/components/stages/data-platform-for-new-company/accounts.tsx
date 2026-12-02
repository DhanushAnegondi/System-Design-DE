"use client";

// The accounts of the platform, drawn with the site's board: two toggles above it, the environment looked at and what a region loss
// needs. The environment not chosen is dimmed, and nothing moves at rest or under reduced motion.
import { useState, type ReactNode } from "react";
import { Board, HeaderBox, type BoardProps } from "@/components/boards";
import type { ArchIconName } from "@/components/icons/brand-icon";
import { Segmented } from "@/components/proto/controls/segmented";

type Env = "prod" | "nonprod";
type Recovery = "day" | "second";

const ENVS = [
  { value: "prod", label: "Prod" },
  { value: "nonprod", label: "Nonprod" },
];
const RECOVERY = [
  { value: "day", label: "Day one" },
  { value: "second", label: "With a second account" },
];

const WIDTH = 288;
const HEIGHT = 104;
const DEEP = 122;
const TOP = 64;
const LOW = 228;
// Wide board: three columns. Left prod, middle shared, right nonprod.
const LEFT = 20;
const MIDDLE = 356;
const RIGHT = 692;

type Panel = BoardProps["panels"][number];

function panel(id: string, x: number, y: number, title: string, icon: ArchIconName, lines: readonly string[], opts: { env?: Env; on?: boolean; data?: string } = {}): Panel {
  const { env, on = true, data } = opts;
  const height = y === TOP ? HEIGHT : DEEP;
  const tags = { ...(env ? { "data-env": env } : {}), ...(data ? { [data]: "" } : {}) };
  const content: ReactNode = (
    <g {...tags} className={`motion-safe:transition-opacity motion-safe:duration-500 ${on ? "" : "opacity-30"}`}>
      <HeaderBox width={WIDTH} height={height} title={[title]} icon={icon}>
        {lines.map((line, i) => <text key={line} x={12} y={78 + i * 18}>{line}</text>)}
      </HeaderBox>
    </g>
  );
  return { id, label: title, x, y, width: WIDTH, height, content };
}

export function AccountsBoard() {
  const [env, setEnv] = useState<Env>("prod");
  const [recovery, setRecovery] = useState<Recovery>("day");
  const second = recovery === "second";
  const prod = env === "prod";
  const panels = [
    panel("prod-account", LEFT, TOP, "Prod account", "s3", ["raw bucket and its copy", "managed Airflow"], { env: "prod", on: prod }),
    panel("prod-database", LEFT, LOW, "PROD database", "snowflake", ["bronze, silver, gold, OPS views", "service roles write; people read"], { env: "prod", on: prod }),
    second
      ? panel("region", MIDDLE, LOW, "Second Snowflake account", "snowflake", ["another region, a copy of PROD", "promoting it makes it read-write", "(Business Critical Edition)"], { data: "data-region" })
      : panel("region", MIDDLE, LOW, "If the region is lost", "s3", ["raw files in the second region", "the warehouse is rebuilt from them", "and the time is not yet drilled"], { data: "data-region" }),
    panel("nonprod-account", RIGHT, TOP, "Nonprod account", "s3", ["its own bucket", "its own Airflow"], { env: "nonprod", on: !prod }),
    panel("dev-database", RIGHT, LOW, "DEV database", "snowflake", ["built from a sample", "personal columns replaced; hand writes"], { env: "nonprod", on: !prod }),
    panel("logs", MIDDLE, TOP, "Logs and security", "secret", ["a cloud account", "shared by both"]),
  ];
  const wires: NonNullable<BoardProps["wires"]> = [
    { id: "prod-loads", points: [[LEFT + 144, TOP + HEIGHT + 2], [LEFT + 144, LOW - 4]], label: { text: "loads", at: [LEFT + 156, 206], anchor: "start" } },
    { id: "dev-loads", points: [[RIGHT + 144, TOP + HEIGHT + 2], [RIGHT + 144, LOW - 4]], label: { text: "loads", at: [RIGHT + 156, 206], anchor: "start" } },
    ...(second ? [{ id: "copy", points: [[LEFT + WIDTH + 2, LOW + 61], [MIDDLE - 4, LOW + 61]] as const, label: { text: "copy", at: [LEFT + WIDTH + 24, LOW + 49] as const } }] : []),
  ];
  return (
    <div className="flex w-full min-w-0 flex-col gap-3 font-mono text-mono-sm">
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Segmented label="Environment" variant="pills" value={env} onChange={(value) => setEnv(value as Env)} options={ENVS} />
        <Segmented label="Recovery" variant="pills" value={recovery} onChange={(value) => setRecovery(value as Recovery)} options={RECOVERY} />
      </div>
      <Board
        title={second ? "One AWS organization, two Snowflake accounts" : "One AWS organization, one Snowflake account"}
        description="Three cloud accounts in one organization: prod, nonprod, and one for logs and security. One Snowflake account on Enterprise Edition with a PROD and a DEV database, or two with a second account in another region. The environment not chosen is dimmed, and the middle box shows what a lost region needs."
        height={372}
        panels={panels}
        wires={wires}
      />
    </div>
  );
}
