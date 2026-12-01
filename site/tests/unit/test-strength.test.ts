// A loop that asserts over found items passes when nothing is found (playbook/errors-and-patterns.md,
// automation 5, P5): the list needs an assertion before the loop.
import { readdirSync, readFileSync } from "node:fs";
import { sep } from "node:path";
import { describe, expect, it } from "vitest";
import debt from "../rules/loops.debt.json";
import { unguardedLoops } from "../rules/loops";

const seeded = `
it("seeded", () => {
  const cells = box.querySelectorAll("td");
  for (const cell of cells) expect(cell.textContent).not.toBe("");
  screen.queryAllByRole("row").forEach((row) => expect(row).toBeVisible());
  for (const link of links.slice(1)) { check(link); expect(link).toBeTruthy(); }
});
it("held", () => {
  const rows = box.querySelectorAll("tr");
  expect(rows.length).toBeGreaterThan(0);
  for (const row of rows) expect(row).toBeTruthy();
  for (const word of ["a", "b"].filter(Boolean)) expect(word).toBeTruthy();
  for (const page of pages.filter(Boolean)) it(page, () => expect(page).toBeTruthy());
  for (const el of screen.getAllByRole("row")) expect(el).toBeTruthy();
});
it("counted after", async () => {
  let seen = 0;
  for (const tab of await tabs.filter(Boolean)) expect(tab).toBeTruthy(), seen++;
  expect(seen).toBeGreaterThan(0);
});
it("awaited and held, then a pairwise walk", async () => {
  await expect(panes.first()).toBeVisible();
  for (const pane of await panes.all()) expect(pane).toBeTruthy();
  expect(rects).toHaveLength(6);
  for (const [i, a] of rects.entries()) for (const b of rects.slice(i + 1)) expect(a).not.toBe(b);
});
`;

const found = readdirSync("tests", { recursive: true, encoding: "utf-8" })
  .map((file) => `tests/${file.split(sep).join("/")}`)
  .filter((file) => /\.(test|spec)\.tsx?$/.test(file))
  // The number keeps a second loop over a listed name from hiding behind the first.
  .flatMap((file) => unguardedLoops(readFileSync(file, "utf-8")).map((list, at, all) => `${file}: ${list} #${all.slice(0, at + 1).filter((x) => x === list).length}`));

describe("test loops over found items", () => {
  it("names each loop that could run zero times and still pass", () => {
    expect(unguardedLoops(seeded)).toEqual(["cells", 'screen.queryAllByRole("row")', "links.slice(1)"]);
  });

  // A known one is listed in tests/rules/loops.debt.json. Never add to it; delete a line when fixed.
  it("has no new one", () => {
    expect(found.filter((line) => !debt.includes(line))).toEqual([]);
  });

  it("keeps no fixed one in the debt list", () => {
    expect(debt.filter((line) => !found.includes(line))).toEqual([]);
  });
});
