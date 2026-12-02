// Every node of a data file names an official mark or a curated role (IC-1, IC-2): no unnamed or grey-box node.
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ROLE_ICONS } from "../../src/components/icons/brand-icon";

const root = join(__dirname, "../../..");
const files = readdirSync(join(root, "data"), { recursive: true, encoding: "utf8" }).filter(
  (f) => f.endsWith("stage.yaml") || (f.includes("architecture") && f.endsWith(".yaml")),
);
const named = new Set(files.flatMap((f) => [...readFileSync(join(root, "data", f), "utf8").matchAll(/logo: ([a-z0-9-]+)/g)].map((m) => m[1])));


describe("architecture logos", () => {
  const render = readFileSync(join(root, "site/src/diagrams/architecture/render.tsx"), "utf8");
  const mapped = render.match(/const LOGOS[^=]*= \{([^}]*)\}/)![1].split(",").map((s) => s.trim());

  it.each([...named])("%s is a role or is mapped to a committed file", (name) => {
    if (Object.hasOwn(ROLE_ICONS, name)) return;
    expect(mapped).toContain(name);
    expect(existsSync(join(root, "site/src/diagrams/architecture/logos", `${name}.svg`))).toBe(true);
  });
});
