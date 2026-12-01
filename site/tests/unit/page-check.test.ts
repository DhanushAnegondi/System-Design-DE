// @vitest-environment node
// scripts/page-check.mjs, run as a page builder runs it, against two served fixtures: one with a seeded fault
// of each kind, one with none. Each expected line is read by hand off tests/fixtures/page-check/faults.html.
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const html = (name: string) => readFileSync(join(process.cwd(), "tests/fixtures/page-check", `${name}.html`));
// One concept and one question, so the route has to be found from the slug.
const routes: Record<string, string> = { "/concepts/clean/": "clean", "/questions/faults/": "faults" };

let server: Server;
const out = mkdtempSync(join(tmpdir(), "page-check-"));

beforeAll(async () => {
  server = createServer((req, res) => {
    const name = routes[req.url!.split("?")[0]];
    if (req.url === "/favicon.ico") return res.writeHead(204).end();
    if (!name) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(html(name));
  });
  await new Promise<void>((done) => server.listen(0, done));
});
afterAll(() => {
  server.close();
  rmSync(out, { recursive: true, force: true });
});

const check = (...args: string[]) =>
  new Promise<{ code: number; lines: string[]; stderr: string }>((done) => {
    const env = { ...process.env, PORT: String((server.address() as AddressInfo).port), OUT: join(out, args[0] ?? "none") };
    execFile(process.execPath, ["scripts/page-check.mjs", ...args], { env }, (error, stdout, stderr) =>
      done({ code: error ? Number(error.code) : 0, lines: stdout.split(/\r?\n/).filter((l) => /^(1440|390) /.test(l)), stderr }),
    );
  });

describe("page-check", () => {
  it("passes a page with nothing wrong and saves the full page, each board tab and the last step", { timeout: 90_000 }, async () => {
    const { code, lines, stderr } = await check("clean");
    expect({ code, lines, stderr }).toEqual({ code: 0, lines: [], stderr: "" });
    for (const width of [1440, 390]) {
      for (const shot of ["page", "board-1-1", "board-1-2", "stage-1"]) expect(existsSync(join(out, "clean", `${shot}-${width}.png`)), `${shot}-${width}`).toBe(true);
    }
  });

  it("fails a faulty page with one line per fault, at each width", { timeout: 90_000 }, async () => {
    const { code, lines } = await check("faults");
    expect(code).toBe(1);
    const expected = [
      /sideways scroll: \d+ px/,
      /clipped: div#scroller /,
      /clipped: div#cut /,
      /clipped: p#ellipsis /,
      /table "Six": 6 rows/,
      /table "Picked": 7 rows/,
      /<pre> outside a code card: bare code/,
      /repo path or script name in text: scripts\/load_orders/,
      /repo path or script name in text: reconcile\.py/,
      /repo path or script name in text: sql\/verify/,
      /repo path or script name in text: results\/last_step/,
      /"How this was made" section/,
      /board text under 9 px: 6\.0 px "tiny label"/,
      /console error: seeded console error/,
    ];
    for (const width of [1440, 390]) {
      const mine = lines.filter((l) => l.startsWith(`${width} `));
      for (const fault of expected) expect(mine.filter((l) => fault.test(l)), `${width} ${fault}`).toHaveLength(1);
    }
  });

  it("says so, with another code, when there is no page for the slug", { timeout: 60_000 }, async () => {
    const { code, stderr } = await check("nowhere");
    expect(code).toBe(2);
    expect(stderr).toContain("no page for nowhere");
  });
});
