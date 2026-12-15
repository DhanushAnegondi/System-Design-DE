// What a page sends the player is packed; the browser must get back exactly what the server had.
import { describe, expect, it, vi } from "vitest";
import { loadViews } from "@/components/page/concept-data";
import { pack, unpack } from "@/lib/pack";
import { blockViews, forClient } from "@/lib/trace/client";
import { loadTraces } from "@/lib/trace/load";

const sent = <T>(value: T) => JSON.parse(JSON.stringify(pack(value)));

vi.mock("server-only", () => ({}));

describe("pack", () => {
  it("rebuilds every captured trace and its views, in the same key order", () => {
    for (const trace of loadTraces()) {
      for (const value of [forClient(trace), blockViews(loadViews(trace))]) {
        expect(JSON.stringify(unpack(sent(value))), trace.id).toBe(JSON.stringify(value));
      }
    }
  });

  it("keeps a repeated row once and gives each use its own object", () => {
    const row = { id: 1, sku: "milk", amount: 3 };
    const packed = pack({ before: [row], after: [{ ...row }] });
    expect(packed.packed).toEqual([[["id", "sku", "amount"], [1], ["milk"], [3]]]);
    const { before, after } = unpack(packed);
    expect(before[0]).toEqual(after[0]);
    expect(before[0]).not.toBe(after[0]);
  });

  it("returns a value that was never packed as it is, and refuses one it could not rebuild", () => {
    const value = { a: [1, 2] };
    expect(unpack(value)).toBe(value);
    expect(() => pack({ "§": 1 })).toThrow(/§/);
  });
});
