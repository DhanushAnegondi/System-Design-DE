// Token lint (03 section 6.3): no raw colour, and no arbitrary spacing, radius or duration, outside styles/tokens.css.
// Usage: node scripts/lint-tokens.mjs [file or directory ...]   (default: src)
// Exit 0 clean, 1 violations, 2 nothing to check.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const TOKENS = "src/styles/tokens.css";
// Installed registry and scaffold files that had literals before this lint existed.
// Skipped when a directory is walked, linted when named. Remove an entry when the file is restyled (03 6.3).
const EXCLUDED = new Set([
  "src/components/card-split-accordian.tsx",
  "src/components/charts/gradients.tsx",
  "src/components/charts/grid-lines.tsx",
  "src/components/charts/pattern-preset.tsx",
  "src/components/charts/tooltip/liquid-glass.tsx",
  "src/components/ui/skiper-ui/skiper40.tsx",
]);

const RULES = [
  ["colour literal", /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|\b(?:rgba?|hsla?|oklch|oklab)\(/i],
  [
    "arbitrary value",
    /(?<![\w[])-?(?:[pm][xytrblse]?|gap(?:-[xy])?|space-[xy]|rounded(?:-[a-z]{1,2})?|duration|delay)-\[(?![^\]]*var\(--)[^\]]*\]/,
  ],
];

const posix = (file) => relative(root, file).replaceAll("\\", "/");
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) return walk(file);
    return /\.(?:[cm]?[jt]sx?|css|mdx)$/.test(entry.name) && !EXCLUDED.has(posix(file)) ? [file] : [];
  });

function main(args) {
  const targets = args.length ? args.map((a) => resolve(a)) : [join(root, "src")];
  let found;
  try {
    found = targets.flatMap((t) => (statSync(t).isDirectory() ? walk(t) : [t]));
  } catch (error) {
    console.error(`lint-tokens: ${error.message}`);
    return 2;
  }
  if (!found.length) {
    console.error("lint-tokens: no files to check");
    return 2;
  }
  const files = found.filter((f) => posix(f) !== TOKENS);
  let hits = 0;
  for (const file of files) {
    readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, i) => {
        for (const [name, pattern] of RULES) {
          const match = line.match(pattern);
          if (!match) continue;
          hits++;
          console.error(`${posix(file)}:${i + 1} ${name}: ${match[0]}`);
        }
      });
  }
  console.log(`lint-tokens: ${files.length} files checked, ${hits} violations`);
  return hits ? 1 : 0;
}

process.exitCode = main(process.argv.slice(2));
