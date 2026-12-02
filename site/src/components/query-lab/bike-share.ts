// The captured bike-share queries as the worksheet reads them. A "broken_<id>" query is the trap of <id>.
import { bikeShareSchema } from "@/components/schema/bike-share";
import { labelOf } from "@/components/schema/model";
import capture from "@/generated/modeling/bike-share.json";
import { stripSqlComments } from "@/lib/sql";
import type { LabQuery, LabView, QueryLabModel } from "./model";

type Captured = (typeof capture.queries)[number] & { elapsed_ms?: number; notes?: LabQuery["notes"] };
const captured: Captured[] = capture.queries;
const tables = bikeShareSchema.tables.map((t) => t.name);

function view(q: Captured, why?: string): LabView {
  const sql = stripSqlComments(q.sql).trim();
  return {
    sql, why, columns: q.columns, rows: q.rows, rowCount: q.row_count, elapsedMs: q.elapsed_ms,
    reads: tables.filter((t) => new RegExp(`\\b${t}\\b`).test(sql)),
  };
}

const modulesOf = (reads: readonly string[]) =>
  bikeShareSchema.modules.filter((m) => bikeShareSchema.tables.some((t) => t.module === m.id && reads.includes(t.name)));

const queries = captured.filter((q) => !q.id.startsWith("broken_")).map((q): LabQuery => {
  const [, chip = q.id, name = q.id] = q.id.match(/^(q\d+)_(.+)$/) ?? [];
  const trap = captured.find((b) => b.id === `broken_${q.id}`);
  const correct = view(q);
  return {
    modules: modulesOf(correct.reads),
    id: q.id, chip, label: labelOf({ name }), question: q.question, persona: q.reader.split(",")[0], reader: q.reader,
    notes: q.notes, correct, trap: trap && view(trap, trap.question),
  };
});
const [first, ...rest] = queries;
if (!first) throw new Error("Missing queries in the bike-share capture");

export const bikeShareQueries: QueryLabModel = {
  queries: [first, ...rest],
  engine: `PostgreSQL ${capture.server_version.split(" ")[0]}`,
  capturedAt: capture.captured_at,
  database: "bikeshare",
  schema: bikeShareSchema,
};
