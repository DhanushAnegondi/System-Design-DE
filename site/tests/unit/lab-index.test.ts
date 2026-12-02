import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen, within } from "@testing-library/react";
import { createElement } from "react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import pkg from "../../package.json";
import type { LabEntry } from "@/lab/types";

vi.mock("server-only", () => ({}));

// vitest runs from site/.
const site = process.cwd();
const fixtures = join(site, "tests/fixtures/lab-index");
const script = join(site, "scripts/gen-lab-index.mjs");
const dirs: string[] = [];
// Inside tests/ so the generated module can be imported; spaces and parentheses like the real path.
const scratch = () => {
  const dir = mkdtempSync(join(fixtures, "tmp (t) "));
  dirs.push(dir);
  return dir;
};
const gen = (cwd: string, ...args: string[]) =>
  spawnSync(process.execPath, [script, ...args], { cwd, encoding: "utf8" });
const generated = async (out: string): Promise<LabEntry[]> => (await import(/* @vite-ignore */ out)).labEntries;

afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

describe("gen-lab-index", () => {
  it("reads src/lab/entries and writes src/lab/index.gen.ts by default", () => {
    const cwd = scratch();
    cpSync(join(fixtures, "entries"), join(cwd, "src/lab/entries"), { recursive: true });
    const run = gen(cwd);
    expect(run.status, run.stderr).toBe(0);
    const out = readFileSync(join(cwd, "src/lab/index.gen.ts"), "utf8");
    expect(out).toContain('from "./entries/c11"');
    expect(out).toContain('from "./entries/c9-3d"');
  });

  it("writes an empty list when there is no entries folder", async () => {
    const cwd = scratch();
    expect(gen(cwd).status).toBe(0);
    expect(await generated(join(cwd, "src/lab/index.gen.ts"))).toEqual([]);
  });

  it("exits 1 when the entries path is not a folder", () => {
    const cwd = scratch();
    writeFileSync(join(cwd, "entries"), "");
    expect(gen(cwd, "entries", "out.ts").status).toBe(1);
    expect(existsSync(join(cwd, "out.ts"))).toBe(false);
  });

  it("is what npm run gen:lab, prebuild and pretypecheck run", () => {
    const scripts: Record<string, string> = pkg.scripts;
    expect(scripts["gen:lab"]).toBe("node scripts/gen-lab-index.mjs");
    expect(scripts.prebuild).toContain("npm run gen:lab");
    expect(scripts.pretypecheck).toContain("npm run gen:lab");
  });

  it("prebuild also writes the lab status", () => {
    expect(pkg.scripts.prebuild).toContain("lab_status.py");
    expect(pkg.scripts.prebuild).toContain("npm run gen:types");
  });
});

describe("/kit/ lab index", () => {
  let entries: LabEntry[];
  beforeAll(async () => {
    const out = join(scratch(), "index.gen.ts");
    const run = gen(site, join(fixtures, "entries"), out);
    expect(run.status, run.stderr).toBe(0);
    entries = await generated(out);
    // The page imports @/lab/index.gen, which must exist for Vite to resolve it.
    expect(gen(site).status).toBe(0);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  // The page reads src/generated/lab-status.json under the working directory.
  const renderIndex = async (list: LabEntry[], status?: string) => {
    const cwd = scratch();
    if (status !== undefined) {
      mkdirSync(join(cwd, "src/generated"), { recursive: true });
      writeFileSync(join(cwd, "src/generated/lab-status.json"), status);
    }
    vi.doMock("@/lab/index.gen", () => ({ labEntries: list }));
    const { default: Page } = await import("@/app/kit/page");
    vi.spyOn(process, "cwd").mockReturnValue(cwd);
    return render(createElement(Page));
  };
  const fixtureStatus = () => readFileSync(join(fixtures, "lab-status.json"), "utf8");
  const row = (name: string) => within(screen.getByRole("article", { name }));
  const [block, card] = ["Iceberg block, 3D C9-3d", "Inspect card C11"];
  const value = (name: string, term: string) =>
    row(name).getByText(term, { selector: "dt" }).nextElementSibling?.textContent;
  const light = (name: string) => row(name).getByText(/^Light theme:/).textContent;

  it("lists each component once by name and ID, linked to its route, in number order", async () => {
    await renderIndex(entries, fixtureStatus());
    // C9 sorts before C11 by number, not by string.
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([block, card]);
    expect(row(block).getByRole("link", { name: block }).getAttribute("href")).toMatch(/^\/kit\/c9\/3d\/?$/);
    expect(row(card).getByRole("link", { name: card }).getAttribute("href")).toMatch(/^\/kit\/c11\/?$/);
    expect(document.body.textContent!.match(/C11/g)).toHaveLength(1);
  });

  it("keeps ticket, fixture and tests inside a closed details element", async () => {
    await renderIndex(entries, fixtureStatus());
    const details = screen.getByRole("article", { name: block }).querySelector("details")!;
    expect(details.open).toBe(false);
    for (const term of ["Ticket", "Fixture", "Tests"]) {
      expect(row(block).getByText(term, { selector: "dt" }).closest("details")).toBe(details);
    }
    expect(value(block, "Ticket")).toBe("P2-08a, P2-08b");
    expect(value(block, "Fixture")).toBe("site/tests/fixtures/lab/c9-3d.json");
    expect(value(block, "Tests")).toBe("site/tests/unit/projection.test.ts");
  });

  it("says each light status in words, from lab-status.json", async () => {
    await renderIndex(entries, fixtureStatus());
    expect(light(block)).toBe("Light theme: approved by you");
    expect(light(card)).toBe("Light theme: passed review, waiting for your approval");
    expect(value(block, "Dark theme")).toBe("passed review, waiting for your approval");
    expect(value(card, "Dark theme")).toBe("not passed in review yet");
  });

  it("shows not passed everywhere when lab-status.json is missing", async () => {
    await renderIndex(entries);
    for (const name of [block, card]) {
      expect(light(name)).toBe("Light theme: not passed in review yet");
      expect(value(name, "Dark theme")).toBe("not passed in review yet");
    }
  });

  it.each([
    ["broken JSON", "{"],
    ["an unknown status", '{"C11":{"light":"done"}}'],
  ])("fails on %s instead of showing a status", async (_, status) => {
    await expect(renderIndex(entries, status)).rejects.toThrow("lab-status.json");
  });

  it("says there are no entries and links nowhere when the list is empty", async () => {
    await renderIndex([]);
    expect(screen.getByText("No lab entries yet.")).toBeTruthy();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });
});
