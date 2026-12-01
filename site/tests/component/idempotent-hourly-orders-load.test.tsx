// Open item 1: a change that an older transaction commits after a newer one was loaded must still reach the target.
// The trigger stamps strictly above the row's previous stamp (tests/pg/test_capture_pg.py runs it on Postgres).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { pages } from "@/content/registry";

const SLUG = "idempotent-hourly-orders-load";
vi.mock("server-only", () => ({}));

// Through a variable: Vite rewrites a `new URL` written in place into an asset address.
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/questions/${SLUG}.mdx`);
const plain = () => page().replace(/<Cite [^>]*\/>/g, "").replace(/[`*]/g, "");

describe("idempotent hourly orders load, late commits", () => {
  it("says the stamp rises per row, cites the card, and lists the card", () => {
    expect(plain()).toContain("So on an update, our trigger never stamps a time at or before the row's current updated_at");
    expect(page()).toContain('<Cite id="postgres--greatest-largest-of-list" />');
    expect(pages.find((p) => p.slug === SLUG)!.cards).toContain("postgres--greatest-largest-of-list");
  });

  it("no longer says a late change can be dropped as not newer", () => {
    expect(plain()).not.toContain("needs a targeted fix");
    expect(plain()).not.toContain("same timestamp need a tie-breaker");
  });
});
