// One rider's row, from a plain hash to released counts. Every value is read from the PostgreSQL capture.
import capture from "@/generated/patterns/p22.json";
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

export type Zone = "file" | "outsider" | "report";
/** `live` marks what this step changed; `from` is the zone it travels from. */
export type Chip = { zone: Zone; label: string; live?: boolean; from?: Zone };

const { asha, hashes, release } = capture;
const n = (value: number) => value.toLocaleString("en-US");
const found = (matches: number) => `${matches} of ${hashes.riders} found`;
const cell = (row: (string | number)[]) => `${row[1]}: ${row[2]}`;

export const MOMENTS = [
  { title: "Replace the email with its hash", text: "The analyst's file now has no email, and anyone can compute the same hash from a list of likely emails." },
  { title: "The outsider hashes the list", text: "Every rider's hash is found in the list, so the plain hash hid nobody." },
  { title: "Use a secret key instead", text: "The hash now depends on a key, so the outsider's hashes no longer match." },
  { title: "Whoever holds the key", text: "With the key, the same list finds every rider again: the token is a pseudonym." },
  { title: "Release counts, not rows", text: "Ten-year age bands leave one group too small to publish." },
  { title: "Widen the band", text: "The two older bands merge, and every released group now has at least 5 riders." },
] as const;

/** Everything on screen after `index` steps. */
export function chips(index: number): Chip[] {
  const at = (zone: Zone, label: string, extra: Omit<Chip, "zone" | "label"> = {}): Chip => ({ zone, label, ...extra });
  const row = at("file", `z1, born ${asha.birth_year}`);
  const hashed = index >= 3 ? `token ${asha.token.slice(0, 8)}...` : `hash ${asha.plain_sha256.slice(0, 8)}...`;
  const first = index === 0 ? at("file", asha.email) : at("file", hashed, { live: index === 1 || index === 3 });
  const list = `${n(hashes.candidates)} emails`;
  const noRows = [at("outsider", "no rider rows")];
  const tries: Chip[][] = [
    [at("outsider", list)],
    [at("outsider", list)],
    [at("outsider", `${n(hashes.candidates)} hashes`), at("outsider", found(hashes.plain_matches), { live: true, from: "file" })],
    [at("outsider", `${n(hashes.candidates)} hashes`), at("outsider", found(hashes.keyed_against_plain), { live: true })],
    [at("outsider", list), at("outsider", "the key", { live: true }), at("outsider", found(hashes.keyed_with_key), { live: true, from: "file" })],
    noRows,
    noRows,
  ];
  const report =
    index === 5
      ? release.ten_year_cells.map((c) => at("report", `${cell(c)}${Number(c[2]) < 5 ? ", too few" : ""}`, { live: true, from: "file" }))
      : index === 6
        ? [...release.released.map((c, i) => at("report", cell(c), { live: i > 0 })), at("report", `total: ${release.released_total}`)]
        : [];
  return [first, row, ...tries[index], ...report];
}

export const scene: Scene = {
  id: "anonymize-or-pseudonymize",
  name: "One rider's row, and who can get back to them",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...MOMENTS.map((m, i) => ({ id: `moment-${i + 1}`, title: m.title, text: m.text, zones: [], at: {} })),
  ],
};

const base = sceneTrace(scene);
export const trace = {
  ...base,
  phases: [
    { id: "tokens", label: "Can anyone find the rider?" },
    { id: "counts", label: "Counts only" },
  ],
  steps: base.steps.map((step, i) => ({ ...step, phase: i < 4 ? "tokens" : "counts" })) as typeof base.steps,
};
