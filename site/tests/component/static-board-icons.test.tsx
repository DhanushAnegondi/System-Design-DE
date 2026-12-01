// IC-1 and IC-2 on the published static boards: every header of an architecture drawing carries its mark or role icon.
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { loadViews } from "@/components/page/concept-data";
import { buildIcebergBoards } from "@/components/stages/iceberg-one-commit/boards";
import { hourlyBoards } from "@/components/stages/idempotent-hourly-orders-load/boards";
import { kafkaBoards } from "@/components/stages/kafka-partitions-offsets-groups/boards";
import { loadTraces } from "@/lib/trace/load";

vi.mock("next/font/google", () => ({ IBM_Plex_Mono: () => ({ className: "plex" }) }));
vi.mock("server-only", () => ({}));

afterEach(cleanup);

const trace = loadTraces().find((t) => t.id === "concept-commit-overwrite")!;
const icebergBoards = buildIcebergBoards(trace, loadViews(trace));

it.each([
  ["hourly load architecture", hourlyBoards, "architecture", ["airflow", "postgres", "python"]],
  ["Kafka architecture", kafkaBoards, "architecture", ["service", "kafka", "service"]],
  ["Kafka connected systems", kafkaBoards, "connected", ["postgres", "kafka", "kafka", "msk"]],
  ["Iceberg ecosystem and checks", icebergBoards, "ecosystem", ["python", "iceberg", "service"]],
] as const)("%s: each system header has its icon, on the desk and on a phone", (_, boards, id, icons) => {
  const board = boards.find((b) => b.id === id)!;
  const { container } = render(<>{board.content}</>);
  for (const drawing of [".sd-board-wide", ".sd-board-stacked"]) {
    const drawn = [...container.querySelectorAll(`${drawing} [data-icon]`)].map((i) => i.getAttribute("data-icon"));
    expect(drawn, drawing).toEqual(icons);
  }
});
