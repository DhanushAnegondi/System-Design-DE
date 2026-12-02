// Server only: reads the topic's data/<slug>/stage.yaml as `make site-data` copied it (schema-checked there).
import type { ArchitectureData } from "@/diagrams/architecture/types";
import { GENERATED } from "@/lib/trace/load";
import { loadListed } from "@/lib/trace/manifest";
import type { Trace } from "@/player/types";

export function loadStage(slug: string, trace: Trace): ArchitectureData {
  const data = loadListed(GENERATED, `stage/${slug}.json`, (json) => json as ArchitectureData);
  const missing = trace.steps.filter((s) => !data.steps?.[s.id]).map((s) => s.id);
  if (missing.length) throw new Error(`stage ${slug}: no entry in steps for ${missing.join(", ")}`);
  return data;
}
