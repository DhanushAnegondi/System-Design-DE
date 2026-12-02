// On Windows, next export writes a page's prefetch segments into folders (__next.concepts/x/__PAGE__.txt) while the
// client asks for one dotted file (__next.concepts.x.__PAGE__.txt): Next turns only "/" into ".", not "\\".
// This gives every build the dotted names, so any static host serves them. No-op where Next already wrote them.
import { readdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";

export function flattenSegments(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const path = join(dir, entry.name);
    if (!entry.name.startsWith("__next.")) {
      flattenSegments(path);
      continue;
    }
    for (const file of readdirSync(path, { recursive: true, withFileTypes: true })) {
      if (!file.isFile()) continue;
      const from = join(file.parentPath, file.name);
      renameSync(from, `${path}.${from.slice(path.length + 1).replace(/[\\/]/g, ".")}`);
    }
    rmSync(path, { recursive: true });
  }
}
