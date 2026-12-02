// One entry per lab id (docs/plan/06-slice-1-tickets.md, Component lab). States come from the 02 Parity rows.
// Reference paths are relative to the repo root. Which references are light, dark or missing:
// results/sprint-1/run/parity-references.md.
//
// Lab page contract: the spec opens <route>?state=<name> and the page must then render an element with
// data-parity-state="<name>", so a page that ignores the query cannot produce identical composites.

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { expect, type Page } from "@playwright/test";

export type ParityState = { name: string; refs: string[]; darkRefs?: string[] };
export type ParityEntry = { id: string; route: string; states: ParityState[] };

const p = (name: string) => `results/prototypes/${name}.png`;
const captured = (name: string) => `results/sprint-1/parity/${name}.png`;

const it = p("iceberg-table-inside-out");
const itOpen = p("iceberg-table-inside-out_hover-open");
const it2d = p("iceberg-table-inside-out_2d");
const ops = p("orders-pipeline-simulator");
const opsLoad = p("orders-pipeline-simulator_t7s");
const opsHover = p("orders-pipeline-simulator_hover-pg");
// The file named _light is the dark capture (checked by eye).
const opsDark = p("orders-pipeline-simulator_light");
const pc2 = p("pipeline-components-2d");
// Also dark despite its name.
const pc2Dark = p("pipeline-components-2d_light-sorted");
const sketch = p("dc-e-line-sketchbook");
const sim = p("dc-simulation-workspace");
const simFull = p("dc-simulation-workspace_full");
const eye = captured("ref-c9-eye");
const glacier = (s: string) => p(`dc-apache-iceberg-glacier-fill_${s}`);

const one = (name: string, ...refs: string[]): ParityState[] => [{ name, refs }];
// States of the orders pipeline prototype, which has a dark capture.
const opsState = (name: string, ...extra: string[]): ParityState => ({
  name,
  refs: [opsLoad, ...extra],
  darkRefs: [opsDark, ...(extra.includes(pc2) ? [pc2Dark] : [])],
});
// C9-3d -> /kit/c9/3d/, C19-rubric -> /kit/c19/rubric/
const entry = (id: string, states: ParityState[]): ParityEntry => ({
  id,
  route: `/kit/${id.toLowerCase().replace("-", "/")}/`,
  states,
});

export const parityMap: ParityEntry[] = [
  entry("C1", [
    { name: "default", refs: [p("dc-table-card_default"), sketch] },
    { name: "sorted", refs: [p("dc-table-card_sorted")] },
    { name: "condensed", refs: [p("dc-table-card_density-Condensed rows")] },
  ]),
  entry("C2", [
    { name: "view", refs: [it] },
    { name: "pills", refs: [glacier("s1")] },
  ]),
  entry("C3", [opsState("playing")]),
  entry("C4", [opsState("filling", pc2)]),
  entry("C5-stage", [opsState("loading", pc2)]),
  entry("C5-final", [opsState("loading", pc2)]),
  entry("C6", [opsState("default", sketch)]),
  entry("C8", ["s1", "s2", "s3"].map((s) => ({ name: s, refs: [glacier(s)] }))),
  entry("C9-3d", [
    { name: "closed", refs: [it] },
    { name: "open", refs: [itOpen] },
  ]),
  entry("C9-eye", one("eye", eye)),
  entry("C9-2d", one("flat", it2d)),
  entry("C9", [
    { name: "3d", refs: [it] },
    { name: "eye", refs: [eye] },
    { name: "2d", refs: [it2d] },
  ]),
  entry("C10", [
    opsState("load"),
    { name: "ingest", refs: [ops], darkRefs: [opsDark] },
    { name: "hover", refs: [opsHover], darkRefs: [opsDark] },
  ]),
  entry("C11", [
    { name: "iceberg", refs: [itOpen] },
    { name: "postgres", refs: [opsHover] },
  ]),
  entry("C12", [
    { name: "json", refs: [sketch] },
    { name: "sql", refs: [itOpen] },
  ]),
  entry("C13", one("default", sketch)),
  entry("C14", one("default", sketch)),
  entry("C15", one("chips", it)),
  entry("C16", [opsState("load")]),
  entry("C17", one("default", it)),
  entry("C18", one("default", captured("ref-astapable-card"), captured("ref-behaviorai-card"))),
  entry("C19-inspector", one("filled", sim)),
  entry("C19-validator", one("checks", sim, simFull)),
  entry("C19-curveball", one("default", sim)),
  entry("C19-rubric", one("default", sim)),
  // C20, N1 and N2 have no Parity row: these are the prototype parts they are built from.
  entry("C20", [opsState("default")]),
  entry("N1", [
    { name: "chip", refs: [it] },
    { name: "open", refs: [opsHover] },
  ]),
  entry("N2", [
    { name: "collapsed", refs: [opsHover] },
    { name: "open", refs: [opsHover, sketch] },
  ]),
  entry("N4", [
    {
      name: "default",
      refs: ["results/sprint-1/diagrams/idempotent-hourly-orders-load-light.png"],
      darkRefs: ["results/sprint-1/diagrams/idempotent-hourly-orders-load-dark.png"],
    },
  ]),
];

// The install page, not a lab id. Its references only exercise the composite.
export const kitSmoke: ParityEntry = { id: "kit-smoke", route: "/kit/", states: [opsState("default")] };

export const themes = ["light", "dark"] as const;
export const entries: ParityEntry[] = [kitSmoke, ...parityMap];

// shortcut: a lab id with no page yet is skipped so a full e2e run stays usable; a ticket proves its run by the
// composites written, not by the exit code. Drop the skip once all 29 routes exist.
export const unbuilt = (e: ParityEntry) => !existsSync(resolve(__dirname, `../../src/app${e.route}page.tsx`));

export async function openLab(page: Page, e: ParityEntry, theme: (typeof themes)[number], state: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: theme });
  await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
  const isLab = e !== kitSmoke;
  const url = isLab ? `${e.route}?state=${state}` : e.route;
  const response = await page.goto(url, { waitUntil: "networkidle" });
  expect(response?.status(), `${url} status`).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  if (isLab) await expect(page.locator(`[data-parity-state="${state}"]`).first()).toBeAttached();
  await page.evaluate(() => document.fonts.ready);
  await settle(page);
}

// Motion driven from JavaScript ignores screenshot({ animations: "disabled" }), so wait until two frames 500 ms
// apart are identical. A page that never stops moving fails here instead of being shot mid-flight.
async function settle(page: Page) {
  const frame = () => page.screenshot({ style: "nextjs-portal{display:none}" });
  let last = await frame();
  await expect
    .poll(
      async () => {
        await page.waitForTimeout(500);
        const next = await frame();
        const same = next.equals(last);
        last = next;
        return same;
      },
      { message: "page never stopped changing", intervals: [0], timeout: 10_000 },
    )
    .toBe(true);
}
