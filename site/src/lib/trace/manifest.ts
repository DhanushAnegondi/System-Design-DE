import "server-only";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// manifest.json is a flat map: path relative to the data folder, with "/" -> sha256 hex of the file bytes.
export function readManifest(dir: string): Record<string, string> {
  return JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
}

/** Read one listed JSON file, check its sha256, parse it. Every error names the file. */
export function loadListed<T>(dir: string, name: string, parse: (data: unknown) => T): T {
  const expected = readManifest(dir)[name];
  try {
    if (!expected) throw new Error("not listed in manifest.json");
    const bytes = readFileSync(join(dir, name));
    if (createHash("sha256").update(bytes).digest("hex") !== expected) {
      throw new Error("sha256 differs from manifest.json (stale copy)");
    }
    let data: unknown;
    try {
      data = JSON.parse(bytes.toString("utf8"));
    } catch (error) {
      throw new Error(`not JSON: ${(error as Error).message}`);
    }
    return parse(data);
  } catch (error) {
    throw new Error(`${name}: ${(error as Error).message}`, { cause: error });
  }
}
