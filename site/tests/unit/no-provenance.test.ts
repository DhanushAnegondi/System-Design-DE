// @vitest-environment node
// TX-1: a page says what the reader needs, nothing about how we know it. The one data label is "simulated",
// from components/proto/readouts/simulated.tsx. Reads every string and JSX text, so every step and state is covered.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "../../src");
const LABEL = "components/proto/readouts/simulated.tsx";

const BANNED = new RegExp(
  [
    "\\bcaptured\\b",
    "simulat",
    "illustrat",
    "\\bnot a run\\b",
    "(?<!does )(?<!do )\\bnot run\\b",
    "\\bdid not run\\b",
    "\\bnot (measured|tested|timed|tried|checked here)\\b",
    "docs (also )?do(es)? not",
    "pages? checked",
    "\\bno documented\\b",
    "documentation cited",
    "as (its|the) docs",
    "method and limits",
    "\\bno step was timed\\b",
    "\\bwe (ran|did not)\\b",
    "\\bour code from rows\\b",
    "\\bfrom (the )?docs\\b",
    "\\bderived (by|with)\\b",
    "\\(inferred\\)",
    "run and inference",
    "\\[(aws )?expected\\b",
    "expected, not run",
  ].join("|"),
  "i",
);

/** The published pages: lab and kit routes are dev only. */
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    const name = relative(SRC, path).replaceAll("\\", "/");
    if (/^(lab|generated|app\/lab|app\/kit)(\/|$)/.test(name)) return [];
    if (e.isDirectory()) return files(path);
    return /\.(tsx?|mdx)$/.test(e.name) ? [name] : [];
  });

/** A file path, key or class name in a string is not page text. */
const isCode = (text: string) => !/\s/.test(text.trim()) && /[/_.]/.test(text.trim().replace(/\.$/, ""));

function strings(name: string, source: string): string[] {
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isTypeNode(node)) return;
    const literal = ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node) || ts.isJsxText(node);
    // An object key or an index such as trace["captured"] is not text.
    const key = ts.isPropertyAssignment(node.parent ?? node) && (node.parent as ts.PropertyAssignment).name === node;
    const index = ts.isElementAccessExpression(node.parent ?? node);
    // A value compared or switched on (evidence === "captured") is not shown.
    const compared = ts.isBinaryExpression(node.parent ?? node) && /[=!]==/.test((node.parent as ts.BinaryExpression).operatorToken.getText());
    if (literal && !key && !index && !compared && !isCode(node.text)) found.push(node.text);
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true, name.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS));
  return found;
}

/** MDX prose, line by line: code fences, imports and tag attributes are not prose. */
const prose = (source: string) =>
  source
    .replace(/^```[\s\S]*?^```/gm, "")
    .replace(/^(import|export) .*$/gm, "")
    .replace(/<[A-Za-z][^<>]*\/>/g, "")
    .split("\n");

const hits = (name: string) => {
  const source = readFileSync(join(SRC, name), "utf-8");
  // A string or JSX text is a slice of its file, so a file with no banned wording needs no parse.
  if (!BANNED.test(source)) return [];
  const texts = name.endsWith(".mdx") ? prose(source) : strings(name, source);
  return texts.filter((t) => BANNED.test(t)).map((t) => `${name}: ${t.trim().replace(/\s+/g, " ").slice(0, 160)}`);
};

describe("TX-1 no provenance or disclaimer wording on a page", () => {
  // Reads and parses the whole source tree: seconds on a busy machine.
  it("finds none in the published source", { timeout: 30_000 }, () => {
    expect(files(SRC).filter((f) => f !== LABEL).flatMap(hits)).toEqual([]);
  });

  it("the one label says simulated", () => {
    expect(strings(LABEL, readFileSync(join(SRC, LABEL), "utf-8")).filter((t) => BANNED.test(t))).toEqual(["simulated"]);
  });

  // Captions and labels that reach the page from data files, as scripts/site_data.py writes them.
  it("finds none in the generated captions, roles and labels", () => {
    const found: string[] = [];
    const walk = (value: unknown, key: string, file: string) => {
      if (typeof value === "string") {
        if (/^(caption|title|role|job|moves|label|trailer|note)$/.test(key) && /\s/.test(value) && BANNED.test(value)) found.push(`${file}: ${value.slice(0, 120)}`);
      } else if (value && typeof value === "object") {
        for (const [k, v] of Object.entries(value)) walk(v, Array.isArray(value) ? key : k, file);
      }
    };
    for (const dir of ["traces", "architecture", "stage"]) {
      for (const file of readdirSync(join(SRC, "generated", dir))) walk(JSON.parse(readFileSync(join(SRC, "generated", dir, file), "utf-8")), "", file);
    }
    expect(found).toEqual([]);
  });

  // The mutation check: the scan must see each way the wording has come back before.
  it.each([
    'const a = { source: { label: "captured", value: "x" } };',
    "const a = <p>Not captured: drawn from the pages.</p>;",
    'const a = `Rows after the retry, ${"x"} (simulated)`;',
    'const a = "illustration, not run on Snowflake";',
    'const a = "Our design, not a run";',
    'const a = "We did not run it.";',
  ])("catches %s", (source) => {
    expect(strings("x.tsx", source).some((t) => BANNED.test(t))).toBe(true);
  });
});
