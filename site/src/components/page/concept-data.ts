import "server-only";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { GENERATED } from "@/lib/trace/load";
import { readManifest } from "@/lib/trace/manifest";
import type { Trace } from "@/player/types";

/**
 * The files a trace references, keyed as the Iceberg block asks for them (draft-contract section 2). Each is
 * sha256-checked against manifest.json, as loadListed does; loadListed itself only reads JSON.
 */
export function loadViews(trace: Trace, dir = GENERATED): Record<string, unknown> {
  const manifest = readManifest(dir);
  const files = [...Object.values(trace.initial.files), ...trace.steps.flatMap((s) => s.diff.files)];
  const refs = [
    ...files.flatMap((f) => [f.view, f.kind === "data" ? `rows/${f.path}.json` : undefined]),
    ...trace.steps.flatMap((s) => [s.view, s.sql?.path]),
  ].flatMap((ref) => (ref ? [ref.replace(/^data\/orders\//, "")] : []));

  return Object.fromEntries(
    [...new Set(refs)].map((ref) => {
      const name = `views/${ref}`;
      if (!manifest[name]) throw new Error(`${name}: not listed in manifest.json`);
      const bytes = readFileSync(join(dir, name));
      if (createHash("sha256").update(bytes).digest("hex") !== manifest[name]) {
        throw new Error(`${name}: sha256 differs from manifest.json (stale copy)`);
      }
      const text = bytes.toString("utf8");
      return [ref, ref.endsWith(".json") ? JSON.parse(text) : text];
    }),
  );
}
