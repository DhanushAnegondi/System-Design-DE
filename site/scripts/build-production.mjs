import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { flattenSegments } from "./flatten-segments.mjs";

// Build in an isolated copy so lab routes remain available to any running dev server.
// The copy sits inside site/, so packages resolve from site/node_modules with no link (symlinks need
// developer mode on Windows). Sources are only ever copied; the only deletes are the copy and the old output.
// INCLUDE_LAB=1 opts lab-only builds back in for visual specs.
const root = process.cwd();
const asked = process.env.NEXT_DIST_DIR || "out";
// Next exports distDir ".next" to out/, and root .next belongs to the dev server.
const dist = asked === ".next" ? "out" : asked;
if (basename(dist) !== dist || !/^(out|\.next[-\w]*)$/.test(dist)) {
  throw new Error("NEXT_DIST_DIR must be a local .next-prefixed directory");
}
// A killed build cannot clean up, so remove copies whose process is gone.
const remove = (path) => rmSync(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
const alive = (pid) => {
  try { return process.kill(pid, 0); } catch (error) { return error.code === "EPERM"; }
};
for (const name of readdirSync(root)) {
  const pid = Number(name.split("-")[2]); // NaN for a copy named before the pid was added
  if (name.startsWith(".production-build-") && !(pid > 0 && alive(pid))) remove(join(root, name));
}
// Catching these lets spawnSync return, so `finally` still runs after Ctrl+C.
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]) process.on(signal, () => { process.exitCode = 1; });
const staging = mkdtempSync(join(root, `.production-build-${process.pid}-`));
try {
  for (const name of ["src", "public", "mdx", "package.json", "tsconfig.json", "next.config.ts", "postcss.config.mjs", "mdx-components.tsx"]) {
    const source = join(root, name);
    if (!existsSync(source)) continue;
    cpSync(source, join(staging, name), {
      recursive: true,
      filter: (path) => process.env.INCLUDE_LAB === "1" || resolve(path) !== join(root, "src", "app", "kit"),
    });
  }
  const next = join(root, "node_modules", "next", "dist", "bin", "next");
  const result = spawnSync(process.execPath, [next, "build", staging], { stdio: "inherit", env: process.env });
  if (result.status !== 0) process.exitCode = result.status || 1;
  else if (!existsSync(join(staging, dist, "index.html"))) {
    throw new Error(`the build wrote no ${dist}/index.html; the old output is kept`);
  } else {
    flattenSegments(join(staging, dist));
    const destination = join(root, dist);
    rmSync(destination, { recursive: true, force: true });
    cpSync(join(staging, dist), destination, { recursive: true });
  }
} finally {
  remove(staging);
}
