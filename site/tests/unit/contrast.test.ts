// @vitest-environment node
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { contrast } from "../../scripts/contrast.mjs";

const path = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const cli = (...args: string[]) =>
  spawnSync(process.execPath, [path("../../scripts/contrast.mjs"), ...args], { encoding: "utf8" });

type Fit = { sample: string; from: string; to: string };
type Token = {
  token: string;
  tool: string;
  value: string;
  composite?: string;
  kind: "text" | "non-text";
  contrastOnGround: number;
  source:
    | { type: "measured"; file: string; selector: string; computed: string }
    | { type: "derived"; fits: Fit[]; apply: { from: string; to: string } };
};
const load = (): { ground: string; tokens: Token[] } =>
  JSON.parse(readFileSync(path("../../../results/sprint-1/run/light-tokens.json"), "utf8"));
const find = (token: string, tool: string) =>
  load().tokens.find((t) => t.token === token && t.tool === tool);

// WCAG 2.x, by hand: c <= 0.04045 ? c/12.92 : ((c+0.055)/1.055)^2.4; L = .2126R + .7152G + .0722B.
// #ff0000: L=.2126, 1.05/.2626 = 4.00
// #767676: c=.462745, linear=.181164, 1.05/.231164 = 4.54
// #6b6b73: linear R=G=.147028, B=.171441, L=.148791, 1.05/.198791 = 5.28
describe("contrast", () => {
  it.each([
    ["#ff0000", 4.0],
    ["#767676", 4.54],
    ["#6b6b73", 5.28],
  ])("%s on white is %s:1 in either order", (colour, ratio) => {
    expect(contrast(colour, "#ffffff")).toBeCloseTo(ratio, 2);
    expect(contrast("#ffffff", colour)).toBeCloseTo(ratio, 2);
  });

  it("prints the ratio when run from the command line, on white by default", () => {
    expect(cli("#767676", "#ffffff")).toMatchObject({ status: 0, stdout: "4.54\n" });
    expect(cli("#6b6b73")).toMatchObject({ status: 0, stdout: "5.28\n" });
  });

  it.each([
    [[], "usage:"],
    [["rgb(0,0,0)"], "not a #rrggbb colour: rgb(0,0,0)"],
    [["#000000", "#fff"], "not a #rrggbb colour: #fff"],
    [["#000000", "#ffffff", "#ffffff"], "usage:"],
  ])("exits 2 with a message for arguments %j", (args, message) => {
    const run = cli(...args);
    expect(run.status).toBe(2);
    expect(run.stdout).toBe("");
    expect(run.stderr).toContain(message);
  });
});

// Independent re-implementation of the one derivation method recorded in light-tokens.json.
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function derive(fits: Fit[], apply: { from: string; to: string }) {
  const shares = fits.map(({ sample, from, to }) => {
    const [s, a, b] = [rgb(sample), rgb(from), rgb(to)];
    const d = b.map((v, i) => v - a[i]);
    return d.reduce((n, v, i) => n + v * (s[i] - a[i]), 0) / d.reduce((n, v) => n + v * v, 0);
  });
  const t = shares.reduce((n, v) => n + v, 0) / shares.length;
  const [a, b] = [rgb(apply.from), rgb(apply.to)];
  return "#" + a.map((v, i) => Math.round(v + t * (b[i] - v)).toString(16).padStart(2, "0")).join("");
}

describe("light-tokens.json", () => {
  const ramped = ["iceberg", "delta", "postgres"].flatMap((tool) =>
    ["strong", "fresh", "ramp-1", "ramp-2", "ramp-3", "ramp-4"].map((n) => `${tool} --accent-${n}`),
  );
  const cells = ["all --row-hover", "all --faint", "all --divider", "delta --accent-tint", ...ramped];

  it("has exactly one value for every light cell 02 sections 2.2-2.4 leaves open", () => {
    expect(load().tokens.map((t) => `${t.tool} ${t.token}`).sort()).toEqual([...cells].sort());
  });

  it("keeps the measured values as the light prototypes render them", () => {
    expect(find("--divider", "all")?.value).toBe("#e0e0e4");
    expect(find("--faint", "all")?.value).toBe("#a4a4ac");
    // 55% of #e0e0e4 over white: R,G .55*224+.45*255 = 237.95; B .55*228+.45*255 = 240.15
    expect(find("--row-hover", "all")).toMatchObject({
      value: "rgba(224,224,228,0.55)",
      composite: "#eeeef0",
    });
  });

  // Hand-derived. ramp-1: t = 24987/110813 = .225488, white toward #6d28d9.
  // fresh: t = 4976/13697 = .363291, #6d28d9 toward black.
  it("derives the Iceberg ramp and fresh stroke to the hand-worked values", () => {
    expect(find("--accent-ramp-1", "iceberg")?.value).toBe("#decff6");
    expect(find("--accent-fresh", "iceberg")?.value).toBe("#45198a");
  });

  it("reproduces every derived value from its recorded inputs", () => {
    for (const t of load().tokens) {
      if (t.source.type !== "derived") continue;
      expect(t.value, `${t.tool} ${t.token}`).toBe(derive(t.source.fits, t.source.apply));
    }
  });

  it("records the true contrast on ground, and 4.5:1 or more for any text token", () => {
    const { ground, tokens } = load();
    expect(ground).toBe("#ffffff");
    for (const t of tokens) {
      const ratio = contrast(t.composite ?? t.value, ground);
      const name = `${t.tool} ${t.token}`;
      expect(t.contrastOnGround, name).toBeCloseTo(ratio, 2);
      expect(["text", "non-text"], name).toContain(t.kind);
      if (t.kind === "text") expect(ratio, name).toBeGreaterThanOrEqual(4.5);
    }
  });
});
