// First-load JS per route: gzip -9 bytes of every <script src> in out/<route>/index.html.
// A nomodule script is not fetched by a current browser; it is listed apart and still counted in "all tags".
// Budget (modern bytes, 180 KiB): exit 1 when a route is over it.
// Usage: node scripts/js-weight.mjs [out-dir] [route...]; prints per-chunk rows with --chunks.
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { dirname, join } from "node:path";

const args = process.argv.slice(2).filter((a) => a !== "--chunks");
const [dir = "out", ...routes] = args;
// Every exported page, unless routes are named for a focused check.
const list = routes.length
  ? routes
  : readdirSync(dir, { recursive: true })
      .filter((file) => /(^|[\\/])index\.html$/.test(file))
      .map((file) => dirname(file).replaceAll("\\", "/"))
      .sort();
const BUDGET = 184320;
let failed = false;
for (const route of list) {
  const html = join(dir, route, "index.html");
  if (!existsSync(html)) { console.error(`missing ${html}`); failed = true; continue; }
  let all = 0, modern = 0;
  const rows = [...readFileSync(html, "utf8").matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)].map(([tag, src]) => {
    const bytes = gzipSync(readFileSync(join(dir, src.split("?")[0])), { level: 9 }).length;
    const old = /\bnomodule\b/i.test(tag);
    all += bytes; if (!old) modern += bytes;
    return `    ${String(bytes).padStart(7)} ${src.split("/").pop()}${old ? " (nomodule)" : ""}`;
  });
  console.log(`${route === "." ? "/" : route}: all tags ${all} B, without nomodule ${modern} B, ${rows.length} tags`);
  if (modern > BUDGET) { console.error(`${route}: over budget by ${modern - BUDGET} B`); failed = true; }
  if (process.argv.includes("--chunks")) console.log(rows.join("\n"));
}
process.exit(failed ? 1 : 0);
