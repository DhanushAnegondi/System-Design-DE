// The five static boards of the Iceberg concept page (docs/plan/13 section 1).
// Every filename, snapshot id, row, manifest entry, scan result, SQL check and sizing estimate comes from the
// committed trace, sha256-checked views, table checks and estimate JSON. Uncaptured flows are explicitly marked.
import type { ReactNode } from "react";
import { Board, BoardArrow, CodeBox, HeaderBox, MiniTable, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { HEAD, headAt } from "@/components/proto/thread/geometry";
import checks from "@/generated/checks/orders.json";
import estimate from "@/generated/estimate/iceberg-one-commit.json";
import type { Trace } from "@/player/types";

type OrderRow = {
  order_id: string;
  placed_at: string;
  amount: string;
  status: string;
  _load_id: string;
};
type RowFile = { total: number; rows: OrderRow[] };
type ScanResult = { snapshot_id: string; filter: string | null; row_count: number; planned_files: string[]; rows: OrderRow[] };
type ManifestSummary = {
  manifest_path: string;
  added_snapshot_id: string;
  added_files_count: number;
  deleted_files_count: number;
  added_rows_count: number;
  deleted_rows_count: number;
};
type ManifestListSnapshot = { snapshot_id: string; manifest_list: string; manifests: ManifestSummary[] };
type ManifestEntry = {
  status: "ADDED" | "EXISTING" | "DELETED";
  file_path: string;
  partition: { placed_at_day: string };
  record_count: number;
};
type ManifestFile = { manifest_path: string; entries: ManifestEntry[] };
type MetadataFile = { "current-snapshot-id": string; snapshots: { "snapshot-id": string }[] };

const ink = "var(--s-ink)";
const paper = "var(--s-paper)";
const head = "var(--s-head)";
const codeBg = "var(--s-code)";
const grey = "var(--s-grey)";
const hi = "var(--s-hi)";
const wire = "var(--s-wire)";

const base = (path: string) => path.split(/[\\/]/).at(-1)!;
const viewKey = (path: string) => path.replace(/^data\/orders\//, "");
const num = (value: number) => value.toLocaleString("en-US");

function shortMeta(path: string) {
  const name = base(path);
  const match = name.match(/^(\d+-[0-9a-f]{8})/);
  return match ? `${match[1]}..metadata.json` : name;
}

function shortSnap(path: string) {
  const name = base(path);
  const match = name.match(/^(snap-\d{10})/);
  return match ? `${match[1]}..avro` : name;
}

function shortManifest(path: string) {
  const name = base(path);
  const match = name.match(/^([0-9a-f]{8}).*(-m\d+\.avro)$/);
  return match ? `${match[1]}..${match[2]}` : name;
}

function shortParquet(path: string, withTask = false) {
  const name = base(path);
  const match = name.match(/^\d+-(\d+)-([0-9a-f]{8})/);
  if (!match) return name;
  return withTask ? `${match[1]}-${match[2]}..parquet` : `${match[2]}..parquet`;
}

function partitionDay(path: string) {
  return path.match(/placed_at_day=(\d{4}-\d{2}-\d{2})/)?.[1] ?? "";
}

function Lines({ x, y, lines, bold, step = 16, anchor = "start", small = true }: {
  x: number;
  y: number;
  lines: readonly string[];
  bold?: boolean;
  step?: number;
  anchor?: "start" | "middle";
  small?: boolean;
}) {
  return lines.map((line, i) => (
    <text
      key={`${i}-${line}`}
      x={x}
      y={y + i * step}
      textAnchor={anchor}
      fontWeight={bold ? 600 : undefined}
      className={small ? "sd-board-label" : undefined}
    >
      {line}
    </text>
  ));
}

function LayerBand({ width, height, title, notes, children }: {
  width: number;
  height: number;
  title: string;
  notes: readonly string[];
  children: ReactNode;
}) {
  return (
    <>
      <rect width={width} height={height} rx={12} fill={paper} stroke={ink} strokeWidth={1.4} />
      <text x={22} y={height / 2 - (notes.length > 1 ? 10 : 4)} className="sd-board-header">{title}</text>
      <Lines x={22} y={height / 2 + (notes.length > 1 ? 10 : 14)} lines={notes} step={15} />
      {children}
    </>
  );
}

/** A boxed set of centred lines, for the phone compositions. */
function Node({ x = 12, y, width = 296, fill, dashed, lines }: {
  x?: number; y: number; width?: number; fill: string; dashed?: boolean; lines: readonly string[];
}) {
  return (
    <g>
      <rect x={x} y={y} width={width} height={lines.length * 16 + 16} rx={8} fill={fill} stroke={ink} strokeWidth={1.25} strokeDasharray={dashed ? "4 3" : undefined} />
      <Lines x={x + width / 2} y={y + 21} lines={lines} anchor="middle" />
    </g>
  );
}

function PhoneLayer({ height, title, notes, children }: {
  height: number; title: string; notes: readonly string[]; children: ReactNode;
}) {
  return (
    <>
      <rect width={320} height={height} rx={12} fill={paper} stroke={ink} strokeWidth={1.4} />
      <Lines x={160} y={24} lines={[title]} bold anchor="middle" small={false} />
      <Lines x={160} y={44} lines={notes} step={15} anchor="middle" />
      {children}
    </>
  );
}

export function buildIcebergBoards(trace: Trace, views: Record<string, unknown>): BoardDeckProps["boards"] {
  const step = (id: string) => {
    const found = trace.steps.find((s) => s.id === id);
    if (!found) throw new Error(`missing trace step ${id}`);
    return found;
  };
  const view = <T,>(key: string): T => {
    const found = views[viewKey(key)];
    if (!found) throw new Error(`missing view ${key}`);
    return found as T;
  };
  const engineVersion = (name: string) => trace.engine.find((e) => e.name === name)?.version ?? "";

  const pyiceberg = `PyIceberg ${engineVersion("pyiceberg")}`;
  const spark = `Spark ${engineVersion("spark")}`;

  // Step references and pointers
  const s1Data = step("load-0001-data");
  const s1Man = step("load-0001-manifests");
  const s1List = step("load-0001-manifest-list");
  const s1Commit = step("load-0001-commit");
  const s2 = step("load-0002");
  const s3Commit = step("load-0003-run1-commit");
  const sRead = step("read");
  const sTravel = step("time-travel");
  const sBackfill = step("backfill");
  const sExpire = step("expire");

  const snap1Id = s1Commit.diff.pointers.find((p) => p.name === "main:db.orders")!.to!;
  const snap2Id = s2.diff.pointers.find((p) => p.name === "main:db.orders")!.to!;
  const snap3Id = s3Commit.diff.pointers.find((p) => p.name === "main:db.orders")!.to!;
  const backfillSnapId = sBackfill.diff.pointers.find((p) => p.name === "main:db.orders")!.to!;

  const meta1Path = s1Commit.diff.pointers.find((p) => p.name === "catalog:db.orders")!.to!;
  const meta2Path = s2.diff.pointers.find((p) => p.name === "catalog:db.orders")!.to!;
  const meta5Path = sExpire.diff.pointers.find((p) => p.name === "catalog:db.orders")!.to!;
  const catalogFile = base(s1Commit.diff.files.find((f) => f.kind === "catalog")!.path);

  // Board 1: Logical rows to Parquet files (after load_0002)
  const load1File = s1Data.diff.files.find((f) => f.kind === "data")!;
  const s2Live = s2.live ?? [];
  const load2LiveFiles = s2Live
    .map((filePath) => {
      const fileDiff = s2.diff.files.find((f) => f.path === filePath);
      const rowData = view<RowFile>(`rows/${filePath}.json`);
      return {
        path: filePath,
        day: partitionDay(filePath),
        records: fileDiff?.records ?? rowData.total,
        rows: rowData.rows,
        isNewLoad: rowData.rows[0]?._load_id === "load_0002",
      };
    })
    .sort((a, b) => a.day.localeCompare(b.day) || b.records - a.records);

  const load2TotalRows = load2LiveFiles.reduce((sum, f) => sum + f.records, 0);
  const sampleRows = load2LiveFiles.flatMap((file) =>
    file.rows.slice(0, 2).map((row) => ({
      cells: [row.order_id, row.placed_at.slice(0, 10), row.amount, row.status, shortParquet(file.path)],
      highlight: file.isNewLoad,
    })),
  );
  const newLoad2RowCount = load2LiveFiles.filter((f) => f.isNewLoad).reduce((sum, f) => sum + f.records, 0);

  const rowsPanels: BoardProps["panels"] = [
    {
      id: "logical-rows", label: "Logical rows of db.orders mapped to Parquet files", nextLabel: "Files",
      x: 20, y: 64, width: 632, height: 332,
      phone: {
        width: 320, height: 362,
        content: (
          <HeaderBox width={320} height={362} title={[`TABLE: db.orders (${load2TotalRows} rows)`, `snapshot ${snap2Id}`]}>
            <MiniTable
              x={7} y={66} widths={[104, 82, 120]} headerHeight={24} rowHeight={34}
              headers={["order, placed_at", "amount, status", "file_location"]}
              rows={sampleRows.map(({ cells: [order, day, amount, status, file], highlight }) => ({
                cells: [[order, day], [amount, status], file],
                highlight,
              }))}
            />
            <Lines x={14} y={314} lines={[
              `Shaded rows came from load_0002 (${newLoad2RowCount} rows).`,
              `6 of ${load2TotalRows} live rows shown. The ${load2LiveFiles[0].records} survivors`,
              `were rewritten into ${shortParquet(load2LiveFiles[0].path)}.`,
            ]} />
          </HeaderBox>
        ),
      },
      content: (
        <HeaderBox width={632} height={332} title={["TABLE: db.orders", `snapshot ${snap2Id} (${load2TotalRows} rows)`]}>
          <MiniTable
            x={14} y={66} widths={[78, 86, 62, 68, 198]} headerHeight={24} rowHeight={30}
            headers={["order_id", "placed_at", "amount", "status", "file_location"]}
            rows={sampleRows}
          />
          {/* Curly brace spanning the 4 shaded load_0002 sample rows (y=150..270) */}
          <path d="M514 153q8 0 8 8v41q0 8 8 8q-8 0-8 8v41q0 8-8 8" fill="none" stroke={ink} strokeWidth={1.4} />
          <Lines x={536} y={204} lines={["load_0002", `(${newLoad2RowCount} rows)`]} bold />
          <Lines x={14} y={294} lines={[
            `6 of ${load2TotalRows} live rows shown. Shaded rows came from load_0002;`,
            `the ${load2LiveFiles[0].records} survivors were rewritten into ${shortParquet(load2LiveFiles[0].path)}.`,
          ]} />
        </HeaderBox>
      ),
    },
    {
      id: "parquet-files", label: "Immutable Parquet files after load_0002",
      x: 688, y: 64, width: 292, height: 332,
      content: (
        <HeaderBox width={292} height={332} title={["PARQUET FILES", "immutable on storage"]}>
          <MiniTable
            x={12} y={66} widths={[80, 134, 54]} headerHeight={24} rowHeight={30}
            headers={["Partition", "Parquet file", "Rows"]}
            rows={load2LiveFiles.map((f) => ({
              cells: [f.day, shortParquet(f.path), f.records],
              highlight: f.isNewLoad,
            }))}
          />
          <rect x={12} y={196} width={268} height={118} rx={6} fill={grey} stroke={ink} strokeWidth={1.25} />
          <Lines x={22} y={216} lines={["Replaced (still on disk):"]} bold />
          <Lines x={22} y={234} lines={[
            shortParquet(load1File.path),
            `${load1File.records} rows from load_0001`,
            "Still live in snapshot 1:",
            snap1Id,
          ]} />
        </HeaderBox>
      ),
    },
  ];

  // Board 2: Internal architecture (Catalog Layer, Metadata Layer, Data Layer — opbn layout)
  const snap1ManifestPath = s1Man.diff.files.find((f) => f.kind === "manifest")!.path;
  const snap1ListPath = s1List.diff.files.find((f) => f.kind === "manifest-list")!.path;
  const s2ManifestList = view<ManifestListSnapshot[]>("captured/iceberg/idempotent/step_03_load_0002/manifest-list.json");
  const snap2Entry = s2ManifestList.find((s) => s.snapshot_id === snap2Id)!;
  const snap2Manifests = [...snap2Entry.manifests].sort((a, b) => b.added_rows_count - a.added_rows_count);

  const archDataBoxes = [
    { x: 214, width: 162, file: load1File.path, day: partitionDay(load1File.path), rows: load1File.records ?? 0, live: false },
    { x: 392, width: 174, file: load2LiveFiles[0].path, day: load2LiveFiles[0].day, rows: load2LiveFiles[0].records, live: true },
    { x: 582, width: 174, file: load2LiveFiles[1].path, day: load2LiveFiles[1].day, rows: load2LiveFiles[1].records, live: true },
    { x: 772, width: 170, file: load2LiveFiles[2].path, day: load2LiveFiles[2].day, rows: load2LiveFiles[2].records, live: true },
  ];
  const archManifestBoxes = [
    { x: 214, width: 162, path: snap1ManifestPath, rows: load1File.records ?? 0, live: false },
    { x: 392, width: 174, path: snap2Manifests[0].manifest_path, rows: snap2Manifests[0].added_rows_count, live: true },
    { x: 582, width: 174, path: snap2Manifests[1].manifest_path, rows: snap2Manifests[1].added_rows_count, live: true },
    { x: 772, width: 170, path: snap2Manifests[2].manifest_path, rows: snap2Manifests[2].added_rows_count, live: true },
  ];

  const archPanels: BoardProps["panels"] = [
    {
      id: "catalog-layer", label: "Catalog Layer: atomic metadata pointer swap", nextLabel: "Metadata",
      x: 20, y: 58, width: 960, height: 130,
      phone: {
        width: 320, height: 258,
        content: (
          <PhoneLayer height={258} title="Catalog Layer" notes={["Last: atomic swap", "only swap exposes writes"]}>
            <Node y={70} fill={paper} lines={["Iceberg Catalog", `${catalogFile} (SQLite)`, "db.orders pointer"]} />
            <BoardArrow points={[[160, 134], [160, 160]]} />
            <Node y={160} fill={head} lines={[shortMeta(meta2Path), "current (load_0002)"]} />
            <Node y={208} fill={grey} dashed lines={[`previous: ${shortMeta(meta1Path)}`]} />
          </PhoneLayer>
        ),
      },
      content: (
        <LayerBand width={960} height={130} title="Catalog Layer" notes={["Last: atomic swap", "only swap exposes writes"]}>
          <rect x={198} y={24} width={154} height={82} rx={10} fill={paper} stroke={ink} strokeWidth={1.4} />
          <Lines x={275} y={48} lines={["Iceberg Catalog"]} bold anchor="middle" small={false} />
          <Lines x={275} y={68} lines={[`${catalogFile} (SQLite)`, "db.orders pointer"]} anchor="middle" />

          <rect x={410} y={56} width={226} height={56} rx={8} fill={grey} stroke={ink} strokeWidth={1.2} strokeDasharray="4 3" />
          <Lines x={523} y={79} lines={[shortMeta(meta1Path), "previous (load_0001)"]} anchor="middle" />

          <rect x={686} y={56} width={250} height={56} rx={8} fill={head} stroke={ink} strokeWidth={1.5} />
          <Lines x={811} y={79} lines={[shortMeta(meta2Path)]} bold anchor="middle" />
          <Lines x={811} y={96} lines={["current (load_0002)"]} anchor="middle" />

          {/* Old faded pointer */}
          <BoardArrow points={[[352, 82], [409, 82]]} faded />

          {/* Current solid pointer */}
          <path data-thread d="M352 42C420 28 811 22 811 53" fill="none" stroke={wire} strokeWidth={2.25} />
          <path d={HEAD} transform={headAt("M352 42C420 28 811 22 811 53")} fill={wire} />
          <text x={592} y={20} textAnchor="middle" className="sd-board-arrowLabel">Current (atomic pointer swap)</text>
        </LayerBand>
      ),
    },
    {
      id: "metadata-layer", label: "Metadata Layer: manifest lists and manifest files", nextLabel: "Data",
      x: 20, y: 210, width: 960, height: 210,
      phone: {
        width: 320, height: 418,
        content: (
          <PhoneLayer height={418} title="Metadata Layer" notes={["list names manifests", "manifest names files", "bounds + row counts"]}>
            <Node y={86} fill={hi} dashed lines={[shortSnap(snap1ListPath), `Manifest List (snap 1, ${load1File.records} rows)`]} />
            <BoardArrow points={[[160, 134], [160, 152]]} />
            <Node y={152} fill={grey} dashed lines={[shortManifest(archManifestBoxes[0].path), `Manifest (${archManifestBoxes[0].rows} rows)`]} />
            <Node y={214} fill={hi} lines={[shortSnap(snap2Entry.manifest_list), `Manifest List (current, ${load2TotalRows} rows, ${snap2Manifests.length} manifests)`]} />
            <BoardArrow points={[[160, 262], [160, 280]]} />
            {archManifestBoxes.slice(1).map((box, i) => (
              <Node key={box.path} y={280 + i * 44} fill={codeBg} lines={[`${shortManifest(box.path)} (${box.rows} rows)`]} />
            ))}
          </PhoneLayer>
        ),
      },
      content: (
        <LayerBand width={960} height={210} title="Metadata Layer" notes={["list names manifests", "manifest names files", "bounds + row counts"]}>
          <rect x={236} y={22} width={276} height={58} rx={8} fill={hi} stroke={ink} strokeWidth={1.2} strokeDasharray="4 3" />
          <Lines x={374} y={45} lines={[shortSnap(snap1ListPath)]} bold anchor="middle" />
          <Lines x={374} y={63} lines={[`Manifest List (snap 1, ${load1File.records} rows)`]} anchor="middle" />

          <rect x={578} y={22} width={346} height={58} rx={8} fill={hi} stroke={ink} strokeWidth={1.5} />
          <Lines x={751} y={45} lines={[shortSnap(snap2Entry.manifest_list)]} bold anchor="middle" />
          <Lines x={751} y={63} lines={[`Manifest List (current, ${load2TotalRows} rows, ${snap2Manifests.length} manifests)`]} anchor="middle" />

          {archManifestBoxes.map((box) => (
            <g key={box.path}>
              <rect
                x={box.x} y={132} width={box.width} height={58} rx={8}
                fill={box.live ? codeBg : grey} stroke={ink} strokeWidth={box.live ? 1.4 : 1.2}
                strokeDasharray={box.live ? undefined : "4 3"}
              />
              <Lines x={box.x + box.width / 2} y={155} lines={[shortManifest(box.path)]} bold={box.live} anchor="middle" />
              <Lines x={box.x + box.width / 2} y={173} lines={[`Manifest (${box.rows} rows)`]} anchor="middle" />
            </g>
          ))}

          {/* Manifest list -> manifest arrows */}
          <BoardArrow points={[[374, 80], [295, 131]]} axis="y" faded />

          <BoardArrow points={[[751, 80], [479, 131]]} axis="y" />
          <BoardArrow points={[[751, 80], [669, 131]]} axis="y" />
          <BoardArrow points={[[751, 80], [857, 131]]} axis="y" />
        </LayerBand>
      ),
    },
    {
      id: "data-layer", label: "Data Layer: immutable Parquet data files",
      x: 20, y: 446, width: 960, height: 132,
      phone: {
        width: 320, height: 262,
        content: (
          <PhoneLayer height={262} title="Data Layer" notes={["holds the rows", "never edited in place", "in manifest order"]}>
            {archDataBoxes.map((box, i) => (
              <Node
                key={box.file} x={12 + (i % 2) * 152} y={86 + Math.floor(i / 2) * 88} width={144}
                fill={box.live ? head : grey} dashed={!box.live}
                lines={["PARQUET", shortParquet(box.file), box.day, `${box.rows} rows (${box.live ? "live" : "snap 1"})`]}
              />
            ))}
          </PhoneLayer>
        ),
      },
      content: (
        <LayerBand width={960} height={132} title="Data Layer" notes={["holds the rows", "never edited in place"]}>
          {archDataBoxes.map((box) => (
            <g key={box.file}>
              <rect
                x={box.x} y={20} width={box.width} height={92} rx={6}
                fill={box.live ? head : grey} stroke={ink} strokeWidth={box.live ? 1.4 : 1.2}
                strokeDasharray={box.live ? undefined : "4 3"}
              />
              <Lines x={box.x + box.width / 2} y={40} lines={["PARQUET"]} anchor="middle" />
              <Lines x={box.x + box.width / 2} y={60} lines={[shortParquet(box.file)]} bold={box.live} anchor="middle" />
              <Lines x={box.x + box.width / 2} y={78} lines={[box.day]} anchor="middle" />
              <Lines x={box.x + box.width / 2} y={96} lines={[`${box.rows} rows (${box.live ? "live" : "snap 1"})`]} anchor="middle" />
            </g>
          ))}
        </LayerBand>
      ),
    },
  ];

  // Board 3: Scan pruning and time travel
  const readScan = view<ScanResult>(sRead.view!);
  const travelScan = view<ScanResult>(sTravel.view!);
  const s3ManifestList = view<ManifestListSnapshot[]>("captured/iceberg/idempotent/step_04_load_0003_run1/manifest-list.json");
  const snap3Entry = s3ManifestList.find((s) => s.snapshot_id === snap3Id)!;
  const plannedBasenames = new Set(readScan.planned_files.map(base));

  const s3Live = s3Commit.live ?? [];
  // Match each manifest in snapshot 3 to its day and planned status via its UUID prefix
  const snap3ManifestRows = snap3Entry.manifests.map((m) => {
    const prefix = base(m.manifest_path).slice(0, 8);
    const matchingFiles = s3Live.filter((p) => base(p).includes(prefix));
    const day = partitionDay(matchingFiles[0] ?? "");
    const planned = matchingFiles.some((p) => plannedBasenames.has(base(p)));
    return {
      manifest: shortManifest(m.manifest_path),
      day,
      filesAndRows: `${m.added_files_count} (${m.added_rows_count})`,
      planned,
    };
  }).sort((a, b) => Number(b.planned) - Number(a.planned) || a.day.localeCompare(b.day));

  const snap3TotalRows = snap3Entry.manifests.reduce((sum, m) => sum + m.added_rows_count, 0);
  const scanPanels: BoardProps["panels"] = [
    {
      id: "scan-plan", label: "Two-stage scan pruning for 2026-11-24", nextLabel: "Prune",
      x: 20, y: 64, width: 294, height: 378,
      content: (
        <HeaderBox width={294} height={378} title={["CURRENT SNAPSHOT", snap3Id]}>
          <CodeBox x={12} y={66} width={270} lines={[
            `filter: ${readScan.filter}`,
            `${snap3Entry.manifests.length} manifests, ${s3Live.length} data files`,
            `${snap3TotalRows} live rows across 2 days`,
          ]} />
          <Lines x={14} y={144} lines={["Stage 1: manifest list"]} bold />
          <Lines x={14} y={162} lines={["Partition range skips whole", "manifests that cannot match."]} />
          <Lines x={14} y={204} lines={["Stage 2: manifest stats"]} bold />
          <Lines x={14} y={222} lines={["Column lower/upper bounds", "rule out single data files."]} />
          <rect x={12} y={266} width={270} height={92} rx={6} fill={hi} stroke={ink} strokeWidth={1.25} />
          <Lines x={147} y={292} lines={[`${s3Live.length} data files -> ${readScan.planned_files.length} planned`]} bold anchor="middle" small={false} />
          <Lines x={147} y={316} lines={[`${readScan.row_count} matching rows returned`, `(${readScan.filter})`]} anchor="middle" />
        </HeaderBox>
      ),
    },
    {
      id: "manifest-pruning", label: "Kept and pruned manifests",
      x: 348, y: 64, width: 334, height: 378,
      content: (
        <HeaderBox width={334} height={378} title={["MANIFEST LIST WALK", `${readScan.planned_files.length} kept, ${snap3Entry.manifests.length - readScan.planned_files.length} pruned`]}>
          <MiniTable
            x={12} y={66} widths={[130, 74, 58, 48]} headerHeight={24} rowHeight={32}
            headers={["Manifest", "Day", "Files (r)", "Plan"]}
            rows={snap3ManifestRows.map((row) => ({
              cells: [row.manifest, row.day, row.filesAndRows, row.planned ? "KEEP" : "skip"],
              highlight: row.planned,
            }))}
          />
          <CodeBox
            x={12} y={234} width={310} payload
            lines={[
              `Planned Parquet files (${readScan.planned_files.length}):`,
              ...readScan.planned_files.map((p) => `  ${shortParquet(p)}`),
              `Returned: ${readScan.row_count} rows (${readScan.rows[0].order_id}..${readScan.rows.at(-1)!.order_id})`,
            ]}
          />
          <Lines x={14} y={336} lines={[
            "A planned file only might hold matches;",
            "the reader still applies the filter.",
          ]} />
        </HeaderBox>
      ),
    },
    {
      id: "time-travel", label: "Time travel to an older snapshot",
      x: 712, y: 64, width: 268, height: 378,
      content: (
        <HeaderBox width={268} height={378} title={["TIME TRAVEL", "by snapshot_id"]} muted>
          <CodeBox x={12} y={66} width={244} lines={[
            "table.scan(",
            "  snapshot_id=",
            `    ${travelScan.snapshot_id}`,
            ")",
          ]} />
          <Lines x={14} y={162} lines={[
            "Walks the same tree from",
            "snapshot 1 manifest list:",
            shortSnap(snap1ListPath),
          ]} />
          <CodeBox
            x={12} y={222} width={244} payload
            lines={[
              `Planned file (${travelScan.planned_files.length}):`,
              `  ${shortParquet(travelScan.planned_files[0])}`,
              `Rows returned: ${travelScan.row_count}`,
              "Filter: none (load_0001)",
            ]}
          />
          <Lines x={14} y={322} lines={[
            "Readable after later merges",
            "until snapshot 1 expires.",
          ]} />
        </HeaderBox>
      ),
    },
  ];

  // Board 4: Overwrite, immutability and snapshot expiry
  const backfillManifestViews = sBackfill.diff.files
    .filter((f) => f.kind === "manifest" && f.view)
    .map((f) => view<ManifestFile>(f.view!));
  const deletedEntries = backfillManifestViews.flatMap((m) => m.entries).filter((e) => e.status === "DELETED");
  const addedEntries = backfillManifestViews.flatMap((m) => m.entries).filter((e) => e.status === "ADDED");
  const reusedLiveFiles = (sBackfill.live ?? []).filter((p) => partitionDay(p) === "2026-11-24");

  const backfillRows = [
    ...deletedEntries.map((e) => ({
      cells: [e.status, shortParquet(e.file_path, true), e.partition.placed_at_day, e.record_count, "delete"],
      highlight: false,
    })),
    ...addedEntries.map((e) => ({
      cells: [e.status, shortParquet(e.file_path), e.partition.placed_at_day, e.record_count, "append"],
      highlight: true,
    })),
    ...reusedLiveFiles.map((p) => {
      const rowFile = view<RowFile>(`rows/${p}.json`);
      return {
        cells: ["REUSED", shortParquet(p), partitionDay(p), rowFile.total, "kept"],
        highlight: false,
      };
    }),
  ];

  const backfillLiveTotal =
    addedEntries.reduce((sum, e) => sum + e.record_count, 0) +
    reusedLiveFiles.reduce((sum, p) => sum + view<RowFile>(`rows/${p}.json`).total, 0);

  const unrefFiles = sExpire.diff.files.filter((f) => f.op === "unreference");
  const unrefData = unrefFiles.filter((f) => f.kind === "data");
  const unrefManifests = unrefFiles.filter((f) => f.kind === "manifest");
  const unrefLists = unrefFiles.filter((f) => f.kind === "manifest-list");
  const expireMeta = view<MetadataFile>("captured/iceberg/idempotent/step_09_expire/metadata.json");
  const expireCheck = (name: string) => sExpire.checks?.find((c) => c.name === name)?.actual ?? 0;

  const expiryBox = (width: number, height: number, widths: readonly number[], x: number) => (
    <HeaderBox width={width} height={height} title={["SNAPSHOT EXPIRY", `${pyiceberg} capture`]} muted>
      <MiniTable
        x={x} y={66} widths={widths} headerHeight={24} rowHeight={28}
        headers={["Expiry check", "Result"]}
        rows={[
          { cells: ["Snapshots expired", `${expireCheck("snapshots_expired")} (${expireMeta.snapshots.length} kept)`] },
          { cells: ["Unreferenced data files", `${unrefData.length} (${unrefData.map((f) => f.records).sort((a, b) => (b ?? 0) - (a ?? 0)).join(", ")})`] },
          { cells: ["Unreferenced manifests", unrefManifests.length] },
          { cells: ["Unreferenced manifest lists", unrefLists.length] },
          { cells: ["Total unreferenced files", expireCheck("files_unreferenced")], highlight: true },
          { cells: ["Files deleted from disk", expireCheck("files_deleted")], highlight: true },
        ]}
      />
      <Lines x={14} y={280} lines={[
        "Time travel to expired snapshots fails.",
        `${shortParquet(reusedLiveFiles[0])} survived because`,
        `current snapshot ${backfillSnapId.slice(0, 10)}.. lists it.`,
        "Spark expire_snapshots removes unused",
        "files.",
      ]} />
    </HeaderBox>
  );

  const overwritePanels: BoardProps["panels"] = [
    {
      id: "backfill", label: "Backfill manifest status entries", nextLabel: "Expire",
      x: 20, y: 64, width: 544, height: 394,
      phone: {
        width: 320, height: 394,
        content: (
          <HeaderBox width={320} height={394} title={["BACKFILL 2026-11-23", "manifest entries (immutable files)"]}>
            <MiniTable
              x={7} y={66} widths={[90, 166, 50]} headerHeight={24} rowHeight={34}
              headers={["status, op", "Parquet file, day", "Rows"]}
              rows={backfillRows.map(({ cells: [status, file, day, rows, op], highlight }) => ({
                cells: [[status, op], [file, day], rows],
                highlight,
              }))}
            />
            <Lines x={14} y={306} step={14} lines={[
              "No file was edited in place. Backfill",
              `marked ${deletedEntries.length} files DELETED and wrote 1`,
              `replacement file of ${addedEntries[0].record_count} rows (6 quick`,
              "cancels excluded). Both 2026-11-24",
              "manifests stayed untouched.",
              `Live total: ${backfillLiveTotal} rows.`,
              "DELETED files stay for older snapshots.",
            ]} />
          </HeaderBox>
        ),
      },
      content: (
        <HeaderBox width={544} height={394} title={["BACKFILL 2026-11-23", "manifest entries (immutable files)"]}>
          <MiniTable
            x={14} y={66} widths={[80, 166, 86, 56, 128]} headerHeight={24} rowHeight={30}
            headers={["Status", "Parquet file", "Day", "Rows", "Snapshot op"]}
            rows={backfillRows}
          />
          <Lines x={14} y={292} lines={[
            `No file was edited in place. Backfill marked ${deletedEntries.length} files DELETED`,
            `and wrote 1 replacement file of ${addedEntries[0].record_count} rows (6 quick cancels excluded).`,
            `Both 2026-11-24 manifests stayed untouched. Live total: ${backfillLiveTotal} rows.`,
            "Files marked DELETED stay on disk while older snapshots reference them.",
          ]} />
        </HeaderBox>
      ),
    },
    {
      id: "expiry", label: "Snapshot expiry results",
      x: 604, y: 64, width: 376, height: 394,
      phone: { width: 320, height: 372, content: expiryBox(320, 372, [190, 116], 7) },
      content: expiryBox(376, 394, [222, 126], 14),
    },
  ];

  // Board 5: Writers, catalog, readers, 3-way count check, sizing
  const countCheck = checks.counts;
  const countSqlLines = countCheck.sql.trimEnd().split("\n");
  const countResult = countCheck.rows[0];
  const dataPerDay = estimate.estimates.find((e) => e.id === "data_files_per_day")!;
  const metaPerDay = estimate.estimates.find((e) => e.id === "metadata_files_per_day")!;
  const snapsKept = estimate.estimates.find((e) => e.id === "snapshots_retained")!;

  const sizingBox = (width: number, height: number, widths: readonly number[], x: number) => (
    <HeaderBox width={width} height={height} title={["COMMIT-RATE SIZING", "arithmetic from assumptions"]} muted>
      <MiniTable
        x={x} y={66} widths={widths} headerHeight={24} rowHeight={32}
        headers={["Metric", "Formula", "Estimate"]}
        rows={[
          { cells: ["Data files/day", `${num(dataPerDay.inputs.commits_per_day!)} x ${dataPerDay.inputs.data_files_per_commit}`, `${num(dataPerDay.value)} /day`] },
          { cells: ["Metadata/day", `${num(metaPerDay.inputs.commits_per_day!)} x ${metaPerDay.inputs.metadata_files_per_commit}`, `${num(metaPerDay.value)} /day`] },
          { cells: ["Snapshots (7d)", `${num(snapsKept.inputs.commits_per_day!)} x ${snapsKept.inputs.snapshot_retention_days}`, num(snapsKept.value)], highlight: true },
        ]}
      />
      <Lines x={14} y={206} lines={[
        `Assumed: 1 commit/min (${num(dataPerDay.inputs.commits_per_day!)}/day), ${snapsKept.inputs.snapshot_retention_days}-day retention.`,
        ...(width < 386
          ? ["1 data + 3 metadata files per append", "(from run)."]
          : ["1 data + 3 metadata files per append (from run)."]),
        "Schedule compaction and snapshot expiry.",
      ]} />
    </HeaderBox>
  );

  const ecosystemPanels: BoardProps["panels"] = [
    {
      id: "writer", label: "PyIceberg writer", nextLabel: "Commit",
      x: 20, y: 64, width: 272, height: 174,
      content: (
        <HeaderBox width={272} height={174} title={["WRITER", pyiceberg]} icon="python">
          <Lines x={14} y={76} lines={[
            "Writes immutable Parquet data",
            "and Avro manifest files.",
            "Swaps metadata pointer",
            "atomically through catalog.",
          ]} />
        </HeaderBox>
      ),
    },
    {
      id: "catalog-storage", label: "Catalog and storage layer", nextLabel: "Read",
      x: 332, y: 64, width: 332, height: 174,
      content: (
        <HeaderBox width={332} height={174} title={["CATALOG & STORAGE", "pointer + warehouse"]} icon="iceberg">
          <Lines x={14} y={76} lines={[
            `Local: SQLite ${catalogFile}`,
            "Cloud: AWS Glue",
            "Current pointer for db.orders:",
            shortMeta(meta5Path),
            "Object store holds metadata + Parquet.",
          ]} />
        </HeaderBox>
      ),
    },
    {
      id: "readers", label: "Table readers and consumers",
      x: 704, y: 64, width: 276, height: 174,
      content: (
        <HeaderBox width={276} height={174} title={["READERS", "snapshot consumers"]} icon="service" muted>
          <Lines x={14} y={76} lines={[
            "PyIceberg scan",
            "Spark Iceberg reader",
            "  (names tables via a catalog)",
            "BI, reports, ML",
            "Readers pin one snapshot until refresh.",
          ]} />
        </HeaderBox>
      ),
    },
    {
      id: "count-check", label: "Three-way row count check",
      x: 20, y: 274, width: 544, height: 262,
      phone: {
        width: 320, height: countSqlLines.length * 15 + 230,
        content: (
          <HeaderBox width={320} height={countSqlLines.length * 15 + 230} title={["THREE-WAY COUNT CHECK", countCheck.file]}>
            <g data-sql="">
              <CodeBox x={12} y={62} width={296} lines={countSqlLines} />
            </g>
            <MiniTable
              x={7} y={countSqlLines.length * 15 + 88} widths={[96, 96, 114]} headerHeight={24} rowHeight={32}
              headers={countCheck.columns}
              rows={[{ cells: [countResult.scanned, countResult.in_files, countResult.in_snapshot], highlight: true }]}
            />
            <Lines x={160} y={countSqlLines.length * 15 + 168} lines={[
              `All three agree: ${countResult.scanned} rows`,
              `Run with ${spark}`,
              "Scan, files metadata and",
              "snapshot summary match.",
            ]} anchor="middle" />
          </HeaderBox>
        ),
      },
      content: (
        <HeaderBox width={544} height={262} title={["THREE-WAY COUNT CHECK", countCheck.file]}>
          <g data-sql="">
            <CodeBox x={12} y={62} width={274} lines={countSqlLines} />
          </g>
          <MiniTable
            x={298} y={84} widths={[74, 74, 86]} headerHeight={24} rowHeight={32}
            headers={countCheck.columns}
            rows={[{ cells: [countResult.scanned, countResult.in_files, countResult.in_snapshot], highlight: true }]}
          />
          <Lines x={415} y={168} lines={[
            `All three agree: ${countResult.scanned} rows`,
            `Run with ${spark}`,
            "Scan, files metadata and",
            "snapshot summary match.",
          ]} anchor="middle" />
        </HeaderBox>
      ),
    },
    {
      id: "sizing", label: "Commit-rate file and snapshot sizing",
      x: 594, y: 274, width: 386, height: 262,
      phone: { width: 320, height: 278, content: sizingBox(320, 278, [118, 98, 90], 7) },
      content: sizingBox(386, 262, [134, 114, 110], 14),
    },
  ];

  return [
    {
      id: "rows",
      label: "Logical rows",
      caption: `Logical rows live in immutable Parquet files grouped by placed_at day. Merging load_0002 wrote new files for snapshot ${snap2Id}.`,
      content: (
        <Board
          title="Table: db.orders (rows to Parquet files)"
          description={`Six sample rows of db.orders after load_0002 (${load2TotalRows} live rows) mapped to three immutable Parquet files, with the replaced ${load1File.records}-row load_0001 file still on disk.`}
          height={434}
          panels={rowsPanels}
          wires={[{ id: "map", points: [[652, 230], [688, 230]] }]}
        />
      ),
    },
    {
      id: "architecture",
      label: "Internal architecture",
      caption: `Each level records where the level below is. The atomic catalog pointer swap comes last and alone exposes snapshot ${snap2Id}.`,
      content: (
        <Board
          title="Apache Iceberg internal architecture"
          description={`Three-layer Apache Iceberg tree for db.orders: Catalog Layer swapping ${shortMeta(meta1Path)} to ${shortMeta(meta2Path)}, Metadata Layer manifest lists and manifests, and Data Layer Parquet files.`}
          height={614}
          panels={archPanels}
          wires={[
            { id: "v1-list", points: [[543, 170], [394, 232]], axis: "y" },
            { id: "v2-list", points: [[831, 170], [771, 232]], axis: "y" },
            { id: "m1-d1", points: [[315, 400], [315, 466]] },
            { id: "m2-d2", points: [[499, 400], [499, 466]] },
            { id: "m3-d3", points: [[689, 400], [689, 466]] },
            { id: "m4-d4", points: [[877, 400], [877, 466]] },
          ]}
        />
      ),
    },
    {
      id: "scan",
      label: "Scan and time travel",
      caption: `Scanning ${readScan.filter} plans ${readScan.planned_files.length} of ${s3Live.length} data files and reads ${readScan.row_count} rows. Passing snapshot_id ${travelScan.snapshot_id} reads all ${travelScan.row_count} rows of load_0001.`,
      content: (
        <Board
          title="Two-stage scan pruning and time travel"
          description={`Snapshot ${snap3Id} has ${s3Live.length} files; filtering ${readScan.filter} plans ${readScan.planned_files.length} files and returns ${readScan.row_count} rows. Time travel to snapshot ${travelScan.snapshot_id} returns ${travelScan.row_count} rows.`}
          height={480}
          panels={scanPanels}
          wires={[{ id: "prune", points: [[314, 224], [348, 224]] }]}
        />
      ),
    },
    {
      id: "overwrite",
      label: "Overwrite and expiry",
      caption: `Backfilling 2026-11-23 marks ${deletedEntries.length} files DELETED and adds 1 file of ${addedEntries[0].record_count} rows. Expiring ${expireCheck("snapshots_expired")} snapshots leaves ${expireCheck("files_unreferenced")} files unreferenced on disk.`,
      content: (
        <Board
          title="Overwrite, immutability and expiry"
          description={`Backfill marks ${deletedEntries.length} Parquet files DELETED and adds a ${addedEntries[0].record_count}-row file. Snapshot expiry removes ${expireCheck("snapshots_expired")} snapshots and leaves ${expireCheck("files_unreferenced")} unreferenced files with ${expireCheck("files_deleted")} deleted on disk in ${pyiceberg}.`}
          height={494}
          panels={overwritePanels}
          wires={[{ id: "expire", points: [[564, 230], [604, 230]] }]}
        />
      ),
    },
    {
      id: "ecosystem",
      label: "Ecosystem and checks",
      caption: `PyIceberg writes through the catalog; readers resolve the current metadata pointer. All three count queries agree on ${countResult.scanned} rows.`,
      content: (
        <Board
          title="Writers, catalog, readers and checks"
          description={`PyIceberg writer, SQLite catalog and AWS Glue expected mapping, PyIceberg and Spark readers, three-way count check returning ${countResult.scanned}, and commit-rate sizing.`}
          height={572}
          panels={ecosystemPanels}
          wires={[
            { id: "commit", points: [[292, 151], [332, 151]], label: { text: "Commit", at: [312, 143] } },
            { id: "read", points: [[664, 151], [704, 151]], label: { text: "Read", at: [684, 143] } },
          ]}
        />
      ),
    },
  ];
}
