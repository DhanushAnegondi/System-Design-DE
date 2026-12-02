// Screenshots each lab route per theme and composites it with the prototype reference.
// Titles are "<lab-id> <theme> <state>": --grep "C11 light" selects one lab id and theme.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { entries, kitSmoke, openLab, parityMap, themes, unbuilt } from "./parity-map";

const repo = resolve(__dirname, "../../..");
const composite = resolve(__dirname, "../../scripts/parity-composite.mjs");

test.describe("parity", () => {
  for (const e of entries) {
    for (const theme of themes) {
      for (const state of e.states) {
        test(`${e.id} ${theme} ${state.name}`, async ({ page }, info) => {
          test.skip(unbuilt(e), `no page for ${e.route} yet`);
          await openLab(page, e, theme, state.name);
          const shot = info.outputPath("shot.png");
          // nextjs-portal is the dev-server indicator, not part of the component.
          await page.screenshot({ path: shot, animations: "disabled", style: "nextjs-portal{display:none}" });
          const name = e === kitSmoke ? `${e.id}-${theme}` : `${e.id.toLowerCase()}-${theme}-${state.name}`;
          const refs = (theme === "dark" && state.darkRefs) || state.refs;
          execFileSync(process.execPath, [
            composite,
            resolve(repo, `results/sprint-1/parity/${name}.png`),
            shot,
            ...refs.map((r) => resolve(repo, r)),
          ]);
        });
      }
    }
  }
});

test.describe("harness", () => {
  const ref = resolve(repo, "results/prototypes/orders-pipeline-simulator_t7s.png");
  const run = (...args: string[]) => spawnSync(process.execPath, [composite, ...args], { encoding: "utf8" });

  test("map has one entry per lab id", () => {
    const ids = (
      "C1 C2 C3 C4 C5-stage C5-final C6 C8 C9-3d C9-eye C9-2d C9 C10 C11 C12 C13 C14 C15 C16 C17 C18 " +
      "C19-inspector C19-validator C19-curveball C19-rubric C20 N1 N2 N4"
    ).split(" ");
    expect(parityMap.map((e) => e.id).sort()).toEqual(ids.sort());
    for (const e of parityMap) {
      expect(e.states.length, e.id).toBeGreaterThan(0);
      for (const s of e.states) expect(s.refs.length, `${e.id} ${s.name}`).toBeGreaterThan(0);
    }
    expect(parityMap.find((e) => e.id === "C9-3d")?.route).toBe("/kit/c9/3d/");
    expect(parityMap.find((e) => e.id === "C19-rubric")?.route).toBe("/kit/c19/rubric/");
  });

  test("composite writes the panels side by side", ({}, info) => {
    const out = info.outputPath("out.png");
    const r = run(out, ref, ref);
    expect(r.status, r.stderr).toBe(0);
    // PNG width is the big-endian integer at byte 16; two 1440 px panels side by side.
    expect(readFileSync(out).readUInt32BE(16)).toBeGreaterThanOrEqual(2880);
  });

  test("composite exits 1 on a missing reference", ({}, info) => {
    const out = info.outputPath("out.png");
    const r = run(out, ref, ref, "no-such-reference.png");
    expect(r.stderr).toContain("missing reference: no-such-reference.png");
    expect(r.status).toBe(1);
    expect(existsSync(out)).toBe(false);
  });

  test("composite exits 1 on a missing screenshot", ({}, info) => {
    const out = info.outputPath("out.png");
    const r = run(out, "no-such-shot.png", ref);
    expect(r.stderr).toContain("missing screenshot: no-such-shot.png");
    expect(r.status).toBe(1);
    expect(existsSync(out)).toBe(false);
  });

  test("composite exits 2 without a reference argument", () => {
    const r = run("out.png", ref);
    expect(r.stderr).toContain("usage:");
    expect(r.status).toBe(2);
  });
});
