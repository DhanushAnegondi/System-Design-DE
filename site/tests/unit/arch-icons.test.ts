// IC-1, IC-2, IC-3 and DS-6: every architecture diagram node and preview card step shows either an official
// product mark in colour or a curated role icon with one icon and one colour per role across every page.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BrandIcon, ROLE_ICONS as ROLE_REGISTRY } from "@/components/icons/brand-icon";
import { ArchMap } from "@/components/preview/arch-map";
import { TopicPreview } from "@/components/preview/topic-preview";
import { arch } from "@/content/arch";
import { streams } from "@/content/arch/dimension-history";
import { restated } from "@/content/arch/late-data-into-closed-partitions";
import type { TopicArch } from "@/content/arch/types";
import { ArchitectureView } from "@/diagrams/architecture/render";
import type { ArchitectureData } from "@/diagrams/architecture/types";
import hourlyArch from "@/generated/architecture/idempotent-hourly-orders-load.json";
import partitionsStage from "@/generated/stage/iceberg-partition-evolution.json";
import reconciliationStage from "@/generated/stage/source-target-reconciliation.json";
import { contrast } from "../../scripts/contrast.mjs";
import { iconFaults, ROLE_ICONS } from "../rules/icons";

const allBoards: TopicArch[] = [...Object.values(arch), streams, restated];

describe("architecture and production board icon rules (IC-1, IC-2, IC-3)", () => {
  it("catches a grey-box fallback and a role given the wrong icon", () => {
    const seeded = {
      slug: "seeded",
      workflow: [{ icon: "generic" as never, title: "Call the API" }],
      nodes: [
        { id: "a", icon: "generic" as never, name: "Orders API", role: "service", job: "", at: [0, 0] as const, cards: [] },
        { id: "b", icon: "job" as never, name: "Billing API", role: "service", job: "", at: [1, 0] as const, cards: [] },
        { id: "c", icon: "cache" as never, name: "Order cache", role: "Redis", job: "", at: [2, 0] as const, cards: [] },
      ],
    };
    expect(iconFaults(seeded)).toEqual([
      'seeded node "a" (Orders API): falls back to "generic"',
      'seeded node "b" (Billing API, service): expected "api", got "job"',
      'seeded node "c" (Order cache, Redis): expected "redis", got "cache"',
      'seeded workflow "Call the API": falls back to "generic"',
    ]);
  });

  it.each(allBoards)("$slug: no node or workflow step falls back to generic and every role uses its one icon", (topic) => {
    expect(topic.nodes.length).toBeGreaterThan(0);
    expect(iconFaults(topic)).toEqual([]);
  });

  it("renders ArchMap and TopicPreview in colour at rest with zero generic boxes across every board", () => {
    expect(allBoards.length).toBeGreaterThan(30);
    for (const topic of allBoards) {
      const mapMarkup = renderToStaticMarkup(createElement(ArchMap, { topic, narrow: false }));
      expect(mapMarkup, `${topic.slug}: ArchMap coloured at rest`).toContain('data-brand="on"');
      expect(mapMarkup, `${topic.slug}: ArchMap no generic icon`).not.toContain('data-icon="generic"');
      const previewMarkup = renderToStaticMarkup(createElement(TopicPreview, { topic, title: topic.slug }));
      expect(previewMarkup, `${topic.slug}: TopicPreview coloured at rest`).toContain('data-brand="on"');
      expect(previewMarkup, `${topic.slug}: TopicPreview no generic icon`).not.toContain('data-icon="generic"');
    }
  });

  it("renders every ArchitectureView node with an official mark or curated colour role icon (no grey fallback)", () => {
    const diagrams = [hourlyArch, partitionsStage, reconciliationStage] as ArchitectureData[];
    expect(diagrams.length).toBe(3);
    for (const data of diagrams) {
      const markup = renderToStaticMarkup(createElement(ArchitectureView, { data }));
      expect(markup, `${data.id}: no grey box rect fallback`).not.toContain("<rect ");
      expect(markup, `${data.id}: no generic icon`).not.toContain('data-icon="generic"');
    }
    const hourlyMarkup = renderToStaticMarkup(createElement(ArchitectureView, { data: hourlyArch as ArchitectureData }));
    expect(hourlyMarkup, "CSV staging file uses curated store role icon").toContain('data-icon="store"');
    expect(hourlyMarkup, "CSV staging file renders role icon in colour").toContain("color:var(--role-store)");
  });

  it("takes the AWS mark for MSK and the job icon for a job that refreshes a cache", () => {
    const node = (name: string, icon: string) => ({ id: "n", icon: icon as never, name, role: "", job: "", at: [0, 0] as const, cards: [] });
    const seeded = { slug: "s", workflow: [], nodes: [node("Kafka (Amazon MSK)", "kafka"), node("Cache refresh job", "cache")] };
    expect(iconFaults(seeded)).toEqual([
      's node "n" (Kafka (Amazon MSK), ): expected "msk", got "kafka"',
      's node "n" (Cache refresh job, ): expected "job", got "cache"',
    ]);
  });

  it("shows product marks in colour at rest, in lists and the sidebar too", () => {
    const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
    expect(css).not.toMatch(/grayscale/);
    expect(css).toMatch(/^\.brand-icon \{[^}]*color: var\(--brand/m);
  });

  it("draws Flink in full colour and Snowflake at 3:1 or better against its own ground", () => {
    const mark = (name: "flink" | "snowflake") => renderToStaticMarkup(createElement(BrandIcon, { name }));
    expect(mark("flink")).toContain('<img aria-hidden="true" data-icon="flink"');
    expect(mark("snowflake")).toContain('<img aria-hidden="true" data-icon="snowflake"');
    const svg = readFileSync(join(process.cwd(), "src/components/icons/marks/snowflake.svg"), "utf8");
    const [ground, bug] = [...svg.matchAll(/fill="(#[0-9a-f]{6})"/gi)].map((m) => m[1]);
    expect(contrast(bug, ground)).toBeGreaterThanOrEqual(3);
  });

  it("gives every curated generic role one unique icon and a token in light and dark mode with at least 3:1 contrast (DS-6)", () => {
    const icons = Object.values(ROLE_REGISTRY).map((r) => r.icon);
    expect(icons.length).toBe(ROLE_ICONS.length);
    expect(new Set(icons).size, "no two roles share an icon").toBe(ROLE_ICONS.length);
    const css = readFileSync(join(process.cwd(), "src/styles/tokens.css"), "utf8");
    const splitMarker = '\n[data-theme="dark"] {';
    const splitAt = css.indexOf(splitMarker);
    expect(splitAt, "dark token block exists in tokens.css").toBeGreaterThan(0);
    const lightSection = css.slice(0, splitAt);
    const darkSection = css.slice(splitAt);
    expect(ROLE_ICONS.length).toBeGreaterThan(8);
    for (const role of ROLE_ICONS) {
      const re = new RegExp(`--role-${role}:\\s*(#[0-9a-f]{6})`, "i");
      const lightHex = lightSection.match(re)?.[1];
      const darkHex = darkSection.match(re)?.[1];
      expect(lightHex, `light token --role-${role}`).toBeTruthy();
      expect(darkHex, `dark token --role-${role}`).toBeTruthy();
      expect(contrast(lightHex!, "#ffffff"), `light --role-${role} (${lightHex}) on #ffffff`).toBeGreaterThanOrEqual(3);
      expect(contrast(darkHex!, "#0b0b0d"), `dark --role-${role} (${darkHex}) on #0b0b0d`).toBeGreaterThanOrEqual(3);
    }
  });
});
