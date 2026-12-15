import { cleanup, render, screen } from "@testing-library/react";
import Ajv2020 from "ajv/dist/2020";
import { ESLint } from "eslint";
import { compile } from "json-schema-to-typescript";
import { rmSync } from "node:fs";
import { createElement } from "react";
import tsconfig from "../../tsconfig.json";
import { afterEach, describe, expect, it, vi } from "vitest";

async function load<T>(path: () => Promise<{ default: T }>, env: Record<string, string>) {
  vi.resetModules();
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  return (await path()).default;
}

const nextConfig = (env: Record<string, string>) => load(() => import("../../next.config"), env);
const playwrightConfig = (env: Record<string, string>) =>
  load(() => import("../../playwright.config"), env);

afterEach(() => {
  vi.unstubAllEnvs();
  cleanup();
});

describe("next.config", () => {
  it("builds a static export that any static host can serve", async () => {
    const config = await nextConfig({ NEXT_DIST_DIR: "" });
    expect(config.output).toBe("export");
    expect(config.trailingSlash).toBe(true);
    expect(config.images?.unoptimized).toBe(true);
  });

  // Next refuses PPR, which cacheComponents turns on, in export mode.
  it("leaves cache components and partial prefetching off", async () => {
    const config = await nextConfig({ NEXT_DIST_DIR: "" });
    expect(config.cacheComponents).toBeFalsy();
    expect(config.partialPrefetching).toBeFalsy();
  });

  it("uses .next unless NEXT_DIST_DIR names another build directory", async () => {
    expect((await nextConfig({ NEXT_DIST_DIR: "" })).distDir).toBe(".next");
    expect((await nextConfig({ NEXT_DIST_DIR: ".next-slot2" })).distDir).toBe(".next-slot2");
  });
});

describe("parallel dev slots", () => {
  // next dev appends any missing glob to tsconfig.json, which dirties the tree.
  it.each([1, 2, 3])("slot %i leaves tsconfig and lint alone", async (slot) => {
    const dir = `.next-slot${slot}`;
    expect(tsconfig.include).toEqual(
      expect.arrayContaining([`${dir}/types/**/*.ts`, `${dir}/dev/types/**/*.ts`]),
    );
    expect(await new ESLint().isPathIgnored(`${dir}/server/chunk.js`)).toBe(true);
  }, 120_000);
});

describe("dev slot tsconfig", () => {
  // next dev rewrites the tsconfig it is given, so a slot gets its own file.
  it("points a dev slot at its own tsconfig and leaves other runs on tsconfig.json", async () => {
    const slot = await nextConfig({ NEXT_DIST_DIR: ".next-slot9", NODE_ENV: "development" });
    expect(slot.typescript?.tsconfigPath).toBe("tsconfig.next-slot9.json");
    rmSync("tsconfig.next-slot9.json");
    expect((await nextConfig({ NEXT_DIST_DIR: ".next-slot9", NODE_ENV: "test" })).typescript?.tsconfigPath).toBeUndefined();
  });
});

// The first import loads all of Playwright: seconds on a busy machine.
describe("playwright.config", { timeout: 30_000 }, () => {
  it.each([
    ["", "4310"],
    ["4340", "4340"],
  ])("with PORT=%j serves and tests port %s", async (PORT, port) => {
    const config = await playwrightConfig({ PORT });
    const server = Array.isArray(config.webServer) ? config.webServer[0] : config.webServer;
    expect(config.use?.baseURL).toBe(`http://localhost:${port}`);
    expect(server?.url).toBe(`http://localhost:${port}`);
    expect(server?.command).toContain(`-p ${port}`);
  });
});

describe("test toolchain", () => {
  it("renders React into jsdom", () => {
    render(createElement("button", null, "Play"));
    expect(screen.getByRole("button", { name: "Play" })).toBeDefined();
  });

  const schema = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    title: "Step",
    type: "object",
    properties: { title: { type: "string" } },
    required: ["title"],
    additionalProperties: false,
  } as const;

  it("validates a draft 2020-12 schema and names the failing path", () => {
    const validate = new Ajv2020().compile(schema);
    expect(validate({ title: "commit" })).toBe(true);
    expect(validate({ title: 1 })).toBe(false);
    expect(validate.errors?.[0]?.instancePath).toBe("/title");
  });

  it("generates a TypeScript type from the same schema", async () => {
    const types = await compile({ ...schema, required: ["title"] }, "Step", { bannerComment: "" });
    expect(types).toContain("export interface Step");
    expect(types).toContain("title: string;");
  });
});
