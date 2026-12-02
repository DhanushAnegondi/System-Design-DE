// What the schema explorer and the worksheet read. A later capture adds modules, a snowflake or kinds here;
// each control appears only once its data exists.
export type Value = string | number | boolean | null;

export type SchemaColumn = {
  name: string;
  type: string;
  /** "PK", "FK", "NK", "SK", "DD". */
  keys: readonly string[];
  scd?: string;
  /** The table this column points at (at its primary key). */
  references?: string;
  module?: string;
};

export type SchemaTable = {
  name: string;
  /** Display name; derived from the table name when absent. */
  label?: string;
  /** "Fact", "Dimension", "Outrigger" or a fact type such as "Accumulating snapshot". */
  kind: string;
  grain?: string;
  module?: string;
  columns: readonly SchemaColumn[];
  sampleRows: readonly (readonly Value[])[];
  rowCount: number;
};

export type SchemaModel = {
  name: string;
  /** The hub of the star. */
  mainFact: string;
  /** Hand placement: table -> [column, top px]. Used when every drawn table has one; else the star layout. */
  slots?: Readonly<Record<string, readonly [number, number]>>;
  tables: readonly SchemaTable[];
  /** Empty: no module chips. */
  modules: readonly { id: string; name: string; blurb: string }[];
  /** Tables the normalized view changes or adds. null: no Flat/Normalized switch. */
  snowflake: readonly SchemaTable[] | null;
};

export type Mode = "flat" | "normalized";

export const layerOf = (t: Pick<SchemaTable, "kind">): "fact" | "dim" => (/dimension|outrigger/i.test(t.kind) ? "dim" : "fact");

export function labelOf(t: Pick<SchemaTable, "name" | "label">) {
  const words = t.name.replace(/^(fct|dim|agg|mart|bridge|br|brg)_/, "").split("_").filter(Boolean).join(" ");
  return t.label ?? (words ? words[0].toUpperCase() + words.slice(1) : t.name);
}
