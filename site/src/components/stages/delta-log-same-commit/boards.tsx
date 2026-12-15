import type { ReactNode } from "react";
import { Board, BoardArrow, CodeBox, HeaderBox, MiniTable, type BoardDeckProps, type BoardProps } from "@/components/boards";
import type { LogAction } from "@/components/proto/delta/delta-block/model";
import type { Trace } from "@/player/types";

const width = 288;
const [left, middle, right] = [20, 356, 692];
const wires: BoardProps["wires"] = [
  { id: "a", points: [[308, 190], [356, 190]] },
  { id: "b", points: [[644, 190], [692, 190]] },
];

function panel(x: number, label: string, children: ReactNode, nextLabel?: string): BoardProps["panels"][number] {
  return {
    id: label, label, x, y: 64, width, height: 316, nextLabel,
    content: <HeaderBox width={width} height={316} title={[label]}>{children}</HeaderBox>,
  };
}

function Lines({ lines, y }: { lines: readonly string[]; y: number }) {
  return lines.map((line, i) => <text key={line} x={12} y={y + i * 20}>{line}</text>);
}

const logFile = (version: number) => `${String(version).padStart(20, "0")}.json`;
/** part-00000-e446c3e1-...-c000.snappy.parquet -> e446c3e1 */
const short = (path: string) => path.split("-")[2];

/** One entry per captured log file, with each data file's row count taken from the add that wrote it. */
function commits(trace: Trace, views: Record<string, unknown>) {
  const refs = trace.steps.flatMap((s) => s.diff.files).filter((f) => f.kind === "metadata");
  const rows = new Map<string, number>();
  return refs.map((ref, version) => {
    const actions = views[ref.view!] as LogAction[];
    const info = actions.find((a) => a.commitInfo)!.commitInfo!;
    const add = actions.find((a) => a.add)?.add;
    const remove = actions.find((a) => a.remove)?.remove;
    if (add) rows.set(add.path, JSON.parse((add as { stats?: string }).stats!).numRecords);
    const data = (file: NonNullable<typeof add>) => ({
      file: short(file.path), size: file.size, rows: rows.get(file.path)!, dataChange: file.dataChange,
    });
    return {
      version,
      operation: info.operation!,
      metrics: (info.operationMetrics ?? {}) as Record<string, number>,
      names: actions.map((a) => Object.keys(a)[0]),
      protocol: actions.find((a) => a.protocol)?.protocol as { minReaderVersion: number; minWriterVersion: number } | undefined,
      add: add && data(add),
      remove: remove && data(remove),
    };
  });
}

export function deltaBoards(trace: Trace, views: Record<string, unknown>): BoardDeckProps["boards"] {
  const log = commits(trace, views);
  const [create, append, merge, merge2, overwrite] = log;
  const check = (step: string) => String(trace.steps.find((s) => s.id === step)!.checks![0].actual);
  const action = (kind: "add" | "remove", file: NonNullable<typeof merge.add>) => [
    `{"${kind}":{`,
    `  "path":"part-00000-${file.file}-…",`,
    `  "size":${file.size},`,
    `  "dataChange":${file.dataChange}}}`,
  ];

  const directory = (
    <Board
      title="A table that describes itself" height={420}
      description="The table directory holds Parquet data files and a _delta_log folder with one numbered JSON file per version. Each line of a log file is one action."
      panels={[
        panel(left, "Table directory", <>
          <CodeBox x={12} y={62} width={264} lines={[
            "warehouse/",
            "  _delta_log/",
            ...log.map((c) => `    ${logFile(c.version)}`),
            ...log.flatMap((c) => (c.add ? [`  part-00000-${c.add.file}-…parquet`] : [])),
          ]} />
          <Lines y={276} lines={["One log file per version.", "The name is 20 digits."]} />
        </>, "Open v0"),
        panel(middle, "Version 0 actions", <>
          {create.names.map((name, i) => (
            <CodeBox key={name} x={12} y={68 + i * 62} width={264} payload lines={[
              name,
              name === "commitInfo" ? `  operation: ${create.operation}`
                : name === "protocol" ? `  reader ${create.protocol!.minReaderVersion}, writer ${create.protocol!.minWriterVersion}`
                : "  table id and schema",
            ]} />
          ))}
          <Lines y={276} lines={["No data file yet: no add action."]} />
        </>, "Open v2"),
        panel(right, "Version 2 actions", <>
          <CodeBox x={12} y={62} width={264} payload lines={[`commitInfo: ${merge.operation}`]} />
          <CodeBox x={12} y={100} width={264} lines={action("add", merge.add!)} />
          <CodeBox x={12} y={184} width={264} lines={action("remove", merge.remove!)} />
          <Lines y={276} lines={["add puts a file in the table.", "remove takes one out."]} />
        </>),
      ]}
      wires={wires}
    />
  );

  const corrected = overwrite.metrics.num_added_rows;
  const copy = (
    <Board
      title="Rewrite, then commit" height={420}
      description="A change writes a whole new Parquet file, then a log entry that adds it and marks the old one as no longer part of the table. The table counts the rows each rewrite carried over."
      panels={[
        panel(left, "1. Write a new file", <>
          <CodeBox x={12} y={68} width={264} payload lines={[
            `old  ${merge.remove!.file}  ${merge.remove!.rows} rows`,
            `new  ${merge.add!.file}  ${merge.add!.rows} rows`,
          ]} />
          <Lines y={140} lines={[
            `Merge of load_0002: ${merge.metrics.num_source_rows} source rows`,
            `${merge.metrics.num_target_rows_updated} updated, ${merge.metrics.num_target_rows_inserted} inserted`,
            `${merge.metrics.num_target_rows_copied} copied unchanged`,
            "The old file is not edited.",
            "No version lists the new file yet.",
          ]} />
        </>, "Commit"),
        panel(middle, "2. Commit one log file", <>
          <CodeBox x={12} y={68} width={264} lines={[
            logFile(merge.version),
            `  add    ${merge.add!.file}`,
            `  remove ${merge.remove!.file}`,
          ]} />
          <Lines y={152} lines={[
            `Before this file: version ${append.version}.`,
            `After it: version ${merge.version}.`,
            "A reader sees one or the other.",
          ]} />
        </>, "Count"),
        panel(right, "Cost of each rewrite", <>
          <MiniTable x={12} y={68} widths={[36, 124, 56, 48]} headers={["Ver.", "Change", "Copied", "Rows"]} rowHeight={44}
            rows={[
              ...[merge, merge2].map((c) => ({
                cells: [
                  `v${c.version}`,
                  [`${c.metrics.num_target_rows_updated} updated`, `${c.metrics.num_target_rows_inserted} inserted`],
                  c.metrics.num_target_rows_copied,
                  c.add!.rows,
                ],
              })),
              {
                cells: [`v${overwrite.version}`, [`${corrected} corrected`, "(overwrite)"], overwrite.add!.rows - corrected, overwrite.add!.rows],
                highlight: true,
              },
            ]} />
          <Lines y={252} lines={[
            "v4 replaces 2026-11-23. Rows of the",
            "next day shared the file, so they",
            "were written again too.",
          ]} />
        </>),
      ]}
      wires={wires}
    />
  );

  const replay = (
    <Board
      title="Replay, time travel and VACUUM" height={420}
      description="Replaying add and remove actions through a version gives its live file. Version 1 still reads the file version 2 removed, until VACUUM deletes it."
      panels={[
        panel(left, "Replay the log", <>
          <MiniTable x={12} y={68} widths={[48, 132, 84]} headers={["Ver.", "Live file", "Rows"]} rowHeight={30}
            rows={log.map((c) => ({
              cells: [`v${c.version}`, c.add?.file ?? "none", c.add?.rows ?? 0],
              highlight: c.version === append.version,
            }))} />
          <Lines y={264} lines={["add makes a file live.", "remove leaves a tombstone."]} />
        </>, "Read"),
        panel(middle, "Time travel", <>
          <CodeBox x={12} y={68} width={264} payload lines={[
            `Read v${append.version}`,
            `  replay v0 to v${append.version}`,
            `  file ${append.add!.file}`,
            `  ${check("time-travel")} rows returned`,
          ]} />
          <Lines y={166} lines={[
            `v${merge.version} removed that file,`,
            "but its bytes are still on disk.",
            `Read v${merge2.version}, one day: ${check("read")} rows`,
            "(filtered after reading, not pruned).",
          ]} />
        </>, "Clean up"),
        panel(right, "Where old reads end", <>
          <CodeBox x={12} y={88} width={264} lines={[
            "VACUUM", "  deletes unreferenced data files", "  older than 7 days by default", "  does not delete log files",
          ]} />
          <CodeBox x={12} y={176} width={264} lines={["_last_checkpoint", "  points to a recent checkpoint"]} />
          <Lines y={246} lines={["A version that needs a deleted file", "can no longer be read.", "This run wrote no checkpoint."]} />
        </>),
      ]}
      wires={wires}
    />
  );

  const chain = (items: readonly string[]) => items.map((item, i) => (
    <g key={item}>
      <CodeBox x={12} y={68 + i * 62} width={264} payload={i === items.length - 1} lines={[item]} />
      {i < items.length - 1 && <BoardArrow points={[[144, 97 + i * 62], [144, 128 + i * 62]]} />}
    </g>
  ));
  const compare = (
    <Board
      title="Delta Lake vs Apache Iceberg" height={420}
      description="By default Delta Lake keeps a numbered log beside the data. Apache Iceberg tracks the current metadata file in a catalog, which leads through manifests to the data files."
      panels={[
        panel(left, "Delta Lake", chain(["table directory", "_delta_log/ numbered JSON", "add and remove actions", "Parquet data files"])),
        panel(middle, "Apache Iceberg", chain(["catalog: current metadata", "metadata file, manifest list", "Manifest files", "data files"])),
        panel(right, "Question by question", <MiniTable x={12} y={62} widths={[64, 100, 100]}
          headers={["", "Delta", "Iceberg"]} rowHeight={45}
          rows={[
            { cells: ["Commit", ["next log", "file"], ["swap to new", "metadata"]] },
            { cells: ["File list", ["add and", "remove"], ["manifest", "files"]] },
            { cells: ["Current", ["log beside", "the data"], ["catalog", "pointer"]] },
            { cells: ["Writers", ["invalidated", "write fails"], ["one swap wins,", "other retries"]] },
            { cells: ["Cleanup", ["VACUUM after", "retention"], ["after snapshot", "expiry"]] },
          ]} />),
      ]}
    />
  );

  return [
    { id: "log", label: "Log and actions", caption: "The table directory carries its own history: one numbered log file per version, one action per line.", content: directory },
    { id: "copy", label: "Rewrite cost", caption: "A few changed rows still mean a whole new file. The log entry is what makes it part of the table.", content: copy },
    { id: "replay", label: "Replay and VACUUM", caption: "Older versions stay readable while both their log entries and their data files exist.", content: replay },
    { id: "compare", label: "Delta vs Iceberg", caption: "The main difference is how a reader finds the current list of files.", content: compare },
  ];
}
