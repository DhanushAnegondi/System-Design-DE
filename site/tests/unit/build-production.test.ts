import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";

// A failing build, and a copy left by a build that was killed, must both leave no .production-build-* folder.
it("leaves no build copy behind after a failed build, including one a killed build left", () => {
  const root = mkdtempSync(join(tmpdir(), "sdde-build-"));
  try {
    mkdirSync(join(root, "node_modules", "next", "dist", "bin"), { recursive: true });
    writeFileSync(join(root, "node_modules", "next", "dist", "bin", "next"), "process.exit(3)");
    mkdirSync(join(root, "src"));
    const dead = spawnSync(process.execPath, ["-e", ""]).pid;
    mkdirSync(join(root, `.production-build-${dead}-abc`));
    mkdirSync(join(root, `.production-build-${process.pid}-live`));
    const result = spawnSync(process.execPath, [resolve("scripts/build-production.mjs")], { cwd: root });
    expect(result.status).toBe(3);
    expect(readdirSync(root).filter((n) => n.startsWith(".production-build-"))).toEqual([`.production-build-${process.pid}-live`]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 60_000);
