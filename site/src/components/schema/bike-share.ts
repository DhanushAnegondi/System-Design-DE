// The bike-share capture as the explorer reads it: core tables, module tables and the normalized dimensions.
import capture from "@/generated/modeling/bike-share.json";
import { layerOf, type SchemaModel, type SchemaTable, type Value } from "./model";

type CapturedTable = {
  label: string;
  kind: string;
  module: string | null;
  grain: string;
  columns: { name: string; type: string; keys: string[]; scd: string | null; references: string | null; module: string | null }[];
  sample_rows: Value[][];
  row_count: number;
};
const data = capture as unknown as {
  tables: Record<string, CapturedTable>;
  modules: SchemaModel["modules"];
  snowflake: { tables: Record<string, CapturedTable> };
};

const tablesFrom = (tables: Record<string, CapturedTable>): SchemaTable[] =>
  Object.entries(tables).map(([name, t]) => ({
    name,
    label: t.label,
    kind: t.kind,
    grain: t.grain,
    module: t.module ?? undefined,
    columns: t.columns.map((c) => ({ ...c, scd: c.scd ?? undefined, references: c.references ?? undefined, module: c.module ?? undefined })),
    sampleRows: t.sample_rows,
    rowCount: t.row_count,
  }));

const all = tablesFrom(data.tables);
const facts = all.filter((t) => layerOf(t) === "fact");
const keys = (t: SchemaTable) => t.columns.filter((c) => c.references).length;
const main = [...facts].sort((a, b) => keys(b) - keys(a))[0];
if (!main) throw new Error("No fact table in the bike-share capture");

export const bikeShareSchema: SchemaModel = {
  name: "Bike-share schema",
  mainFact: main.name,
  // Each module's facts sit beside the dimensions they join, each outrigger beside its parent, so no thread has to pass a table.
  slots: {
    dim_part_category: [0, -458], dim_part: [0, -267], fct_charge: [0, 96],
    fct_part_used: [1, -267], dim_member: [1, 0], dim_payment_method: [1, 191],
    dim_bike: [2, -191], fct_ride: [2, 0], dim_date: [2, 323],
    fct_bike_repair: [3, -191], dim_station: [3, 100], fct_station_day: [3, 311],
    dim_zone: [4, 100],
  },
  tables: [...facts, ...all.filter((t) => layerOf(t) === "dim")],
  modules: data.modules,
  snowflake: tablesFrom(data.snowflake.tables),
};
