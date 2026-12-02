// The hover cards: a commit's own actions, or a data file's facts and first rows.
import type { InspectContent } from "@/components/proto/cards/inspect-card";
import { baseName, type DeltaModel, shortName, type Views } from "./model";
import { commitWords, fileWords } from "./timeline";

type RowsView = { columns: string[]; rows: Record<string, string | number | null>[]; total: number };

export function cardFor(model: DeltaModel, key: string, views: Views): InspectContent | null {
  const commit = model.commits.find((c) => c.name === key);
  if (commit) {
    return {
      title: commit.name,
      chip: commitWords(commit.state, commit.read),
      body: [
        { kind: "kv", entries: [["operation", commit.operation], ["detail", commit.mode]] },
        {
          kind: "table",
          columns: ["action", "file"],
          rows: commit.actions.map((a) => {
            const file = a.add ?? a.remove;
            return [Object.keys(a)[0], file ? shortName(file.path) : ""];
          }),
        },
      ],
      trailer: "one JSON action per line in the file",
    };
  }

  const file = model.files.find((f) => f.path === key);
  if (!file) return null;
  const data = views[`rows/${file.path}.json`] as RowsView | undefined;
  const columns = ["order_id", "customer_id", "amount", "status"].filter((c) => data?.columns.includes(c));
  const rows = data?.rows.slice(0, 5) ?? [];
  return {
    title: baseName(file.path).slice(0, 15),
    chip: fileWords(file.state, file.read, model),
    body: [
      {
        kind: "kv",
        entries: [
          ["numRecords", String(file.records)],
          ["size", String(file.bytes)],
          ["added in", `v${file.addedAt}`],
          ["removed in", file.removedAt === null ? "not removed" : `v${file.removedAt}`],
        ],
      },
      ...(data ? [{ kind: "table" as const, columns, rows: rows.map((row) => columns.map((c) => String(row[c] ?? "null"))) }] : []),
    ],
    trailer: data && data.total > rows.length ? `+ ${data.total - rows.length} more rows` : undefined,
  };
}
