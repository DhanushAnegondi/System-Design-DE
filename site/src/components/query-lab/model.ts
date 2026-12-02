// What the worksheet reads. A trap and notes are optional: their controls appear only when a question carries them.
import type { SchemaModel, Value } from "@/components/schema/model";

export type LabView = {
  sql: string;
  columns: readonly string[];
  rows: readonly (readonly Value[])[];
  rowCount: number;
  elapsedMs?: number;
  /** Trap only: why its answer is wrong. */
  why?: string;
  /** Tables of the schema the statement names. */
  reads: readonly string[];
};

export type LabQuery = {
  id: string;
  /** "q01" */
  chip: string;
  label: string;
  question: string;
  /** Who asks: the tree groups by it. */
  persona: string;
  /** Modules whose tables the question reads. */
  modules: readonly { id: string; name: string }[];
  reader?: string;
  correct: LabView;
  trap?: LabView;
  notes?: { approach?: string[]; why?: string; trap?: string };
};

export type QueryLabModel = {
  queries: readonly [LabQuery, ...LabQuery[]];
  engine: string;
  capturedAt: string;
  /** The database schema the objects live in. */
  database: string;
  schema: SchemaModel;
};
