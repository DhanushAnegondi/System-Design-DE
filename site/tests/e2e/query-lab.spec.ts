// The ported atlas worksheet in a browser: highlighting, the replayed run and the phone layout.
import { expect, test } from "@playwright/test";
import capture from "../../../data/modeling/bike-share/captured/capture.json";

const correct = capture.queries.find(({ id }) => id === "q01_station_revenue")!;
const broken = capture.queries.find(({ id }) => id === "broken_q01_station_revenue")!;
const url = "/kit/query-lab/";

test("highlights the SQL, replays the capture and shows the trap's rows", async ({ page }) => {
  await page.goto(url);
  const lab = page.getByRole("region", { name: "Bike-share queries" });
  await expect(lab.locator(".qw-ed .shiki")).toBeVisible();
  await expect(lab.locator(".qw-ed")).not.toContainText("--");
  const second = lab.getByRole("table", { name: /output of/i }).getByRole("row").nth(2).getByRole("cell");
  await expect(second).toHaveText(correct.rows[1].map(String));
  await lab.getByRole("button", { name: "Replay result" }).click();
  // The strip carries no provenance words since 95f4dd89 (TX-1); a replay keeps the captured result.
  await expect(lab.getByTestId("qw-strip")).toContainText(`${correct.rows.length} rows`);
  await lab.getByRole("button", { name: "Trap" }).click();
  // a value the trap changed carries the correct one beside it
  await expect(second).toHaveText(broken.rows[1].map((v, j) => (v === correct.rows[1][j] ? String(v) : `${v}correct ${correct.rows[1][j]}`)));
  // the explanation follows the statement it explains
  const sql = (await lab.locator(".qw-ed").boundingBox())!;
  expect((await lab.getByRole("complementary").boundingBox())!.y).toBeGreaterThan(sql.y);
});

test("a phone swaps the tree for a select and wraps the SQL", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url);
  const lab = page.getByRole("region", { name: "Bike-share queries" });
  await expect(lab.getByRole("tree")).toBeHidden();
  await lab.getByLabel("Question", { exact: true }).selectOption("q07_top_flows");
  await expect(lab.locator(".qw-ed .shiki")).toBeVisible();
  expect(await lab.locator(".qw-ed").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
