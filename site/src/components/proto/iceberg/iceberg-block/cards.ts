// The file card: each file's own contents (Iceberg Table Inside Out.html:392-460), read from its readable file.
import type { InspectBody, InspectContent } from "@/components/proto/cards/inspect-card";
import type { State } from "@/player/types";
import {
  baseName,
  type BlockItem,
  type ManifestView,
  manifestLists,
  type MetadataView,
  shortId,
  STATE_WORDS,
  viewOf,
  type Views,
} from "./model";

type RowsView = { columns: string[]; rows: Record<string, string | number | null>[]; total: number };

const shortName = (path: string) => {
  const name = baseName(path);
  const suffix = /-m\d+(?=\.avro$)/.exec(name)?.[0] ?? "";
  return `${name.replace(/^(\d+-\d+-)?([0-9a-f]{8}).*$/, "$1$2")}…${suffix}`;
};

function contents(item: BlockItem, table: string, state: State, views: Views): { body: InspectBody[]; trailer?: string } | null {
  const file = state.files[item.path];

  if (item.kind === "data") {
    const data = views[`rows/${item.path}.json`] as RowsView | undefined;
    if (!data) return null;
    const wanted = ["order_id", "customer_id", "amount", "status"].filter((c) => data.columns.includes(c));
    const columns = wanted.length ? wanted : data.columns.slice(0, 4);
    const rows = data.rows.slice(0, 5);
    return {
      body: [
        { kind: "kv", entries: [["record_count", String(file.records)], ["file_size_in_bytes", String(file.bytes)]] },
        { kind: "table", columns, rows: rows.map((row) => columns.map((c) => String(row[c] ?? "null"))) },
      ],
      trailer: data.total > rows.length ? `+ ${data.total - rows.length} more rows` : undefined,
    };
  }

  if (item.kind === "manifest") {
    const view = viewOf<ManifestView>(state, views, item.path);
    if (!view) return null;
    return {
      body: [
        { kind: "kv", entries: [["entries", String(view.entries.length)], ["file_size_in_bytes", String(file.bytes)]] },
        {
          kind: "table",
          columns: ["status", "data file", "records", "partition"],
          rows: view.entries.map((e) => [
            e.status,
            shortName(e.file_path),
            String(e.record_count),
            Object.values(e.partition).join(" "),
          ]),
        },
      ],
    };
  }

  if (item.kind === "manifest-list") {
    const entry = [...manifestLists(state, views).values()].find((l) => l.manifest_list === item.path);
    if (!entry) return null;
    const summary = Object.values(state.files)
      .filter((f) => f.kind === "metadata")
      .flatMap((f) => viewOf<MetadataView>(state, views, f.path)?.snapshots ?? [])
      .find((s) => s["manifest-list"] === item.path)?.summary;
    const facts: [string, string][] = [
      ["snapshot_id", entry.snapshot_id],
      ["parent", entry.parent_snapshot_id ? shortId(entry.parent_snapshot_id) : "none"],
    ];
    if (summary)
      facts.push(
        ["operation", summary.operation],
        ["added / deleted files", `${summary["added-data-files"] ?? 0} / ${summary["deleted-data-files"] ?? 0}`],
        ["total-records", summary["total-records"]],
      );
    return {
      body: [
        { kind: "kv", entries: facts },
        {
          kind: "table",
          columns: ["manifest", "added", "existing", "deleted"],
          rows: entry.manifests.map((m) => [
            shortName(m.manifest_path),
            String(m.added_files_count),
            String(m.existing_files_count),
            String(m.deleted_files_count),
          ]),
        },
      ],
    };
  }

  if (item.kind === "metadata") {
    const meta = viewOf<MetadataView>(state, views, item.path);
    if (!meta) return null;
    const fields = meta.schemas.find((s) => s["schema-id"] === meta["current-schema-id"])?.fields ?? [];
    const spec = meta["partition-specs"].find((s) => s["spec-id"] === meta["default-spec-id"]);
    const partition = spec?.fields.map((f) => `${f.transform}(${fields.find((c) => c.id === f["source-id"])?.name})`) ?? [];
    // Written out by hand: JSON.stringify would quote the 64-bit snapshot ids, which are numbers in the file.
    const wrap = (values: string[], per: number) =>
      values
        .reduce<string[]>((lines, v, i) => (i % per ? [...lines.slice(0, -1), `${lines.at(-1)}, ${v}`] : [...lines, v]), [])
        .join(",\n    ");
    const list = (values: string[], per: number) => (values.length ? `[\n    ${wrap(values, per)}\n  ]` : "[]");
    return {
      body: [
        {
          kind: "json",
          code: [
            "{",
            `  "format-version": ${meta["format-version"]},`,
            // Shortened as the prototype does: the card cannot be scrolled, so every line has to fit.
            `  "table-uuid": "${shortId(meta["table-uuid"])}",`,
            `  "last-sequence-number": ${meta["last-sequence-number"]},`,
            // A table with no snapshot yet has no such field in the file: show none rather than `undefined`.
            ...(meta["current-snapshot-id"] === undefined ? [] : [`  "current-snapshot-id": ${meta["current-snapshot-id"]},`]),
            `  "snapshots": ${list(meta.snapshots.map((s) => s["snapshot-id"]), 2)},`,
            `  "schema": ${list(fields.map((f) => f.name), 3)},`,
            `  "partition-spec": [${partition.join(", ")}]`,
            "}",
          ].join("\n"),
        },
      ],
      trailer: "selected fields",
    };
  }

  type CatalogRow = { table_name: string; metadata_location: string; previous_metadata_location: string | null };
  const row = viewOf<CatalogRow[]>(state, views, item.path)?.find((r) => table.endsWith(r.table_name));
  if (!row) return null;
  const location = (path: string | null) => (path ? `metadata/${baseName(path)}` : "none");
  return {
    body: [
      {
        kind: "kv",
        entries: [
          ["table", table],
          ["metadata_location", location(row.metadata_location)],
          ["previous_metadata_location", location(row.previous_metadata_location)],
          ["commit", "atomic swap of this pointer"],
        ],
      },
    ],
  };
}

export const itemTitle = (item: BlockItem, table: string) => (item.kind === "catalog" ? table : baseName(item.path));

export function cardFor(item: BlockItem, table: string, state: State, views: Views): InspectContent {
  const file = state.files[item.path];
  const found = contents(item, table, state, views);
  // Missing view: the trace's own facts and nothing else.
  const facts: [string, string][] = [
    ["kind", file.kind],
    ["path", file.path],
    ["bytes", String(file.bytes)],
  ];
  if (file.records !== undefined) facts.push(["records", String(file.records)]);
  return {
    title: item.kind === "catalog" ? `catalog ${table}` : itemTitle(item, table),
    // Expiry leaves no snapshot that lists the file; before it, older snapshots still do.
    chip: file.op === "unreference" ? "in no snapshot" : STATE_WORDS[item.state],
    body: found?.body ?? { kind: "kv", entries: facts },
    trailer: found?.trailer,
  };
}
