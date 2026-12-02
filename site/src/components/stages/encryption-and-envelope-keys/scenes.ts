// One zone file written and read with envelope encryption. An illustration of the flow, not a run.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

export type Zone = "kms" | "job" | "storage";
/** `from` is the zone a chip travels from on the step that first shows it there. */
export type Chip = { zone: Zone; label: string; from?: Zone };

export const MOMENTS = [
  { title: "Ask KMS for a data key", text: "KMS makes a key for this one file and returns it twice: plain, and locked by the wrapping key." },
  { title: "Encrypt the file", text: "The export job encrypts the zone file with the plain data key, in its own memory." },
  { title: "Forget the plain key", text: "The job drops the plain copy, and the wrapped copy alone opens nothing." },
  { title: "Store the two together", text: "The encrypted file and its wrapped key go to Amazon S3 as one object, in one upload." },
  { title: "The partner fetches the object", text: "The partner's job gets both, but without a plain data key the file stays unreadable." },
  { title: "The wrapped key goes back to KMS", text: "Only the small key goes to KMS, which checks the caller: this is where access is withdrawn." },
  { title: "KMS answers", text: "An allowed caller gets the plain data key back, and any other caller is refused." },
  { title: "What is left afterwards", text: "S3 still holds only the locked file and key, while an allowed partner keeps what it read." },
] as const;

/** Everything on screen after `index` steps. */
export function chips(index: number, allowed: boolean): Chip[] {
  const at = (zone: Zone, ...labels: string[]): Chip[] => labels.map((label) => ({ zone, label }));
  const wrapping = at("kms", "wrapping key");
  const stored = index >= 4 ? at("storage", "file, encrypted", "data key, wrapped") : [];
  const moved = (list: Chip[], from: Zone) => list.map((c) => ({ ...c, from }));
  const open = allowed ? at("job", "file, readable") : at("job", "file, encrypted");
  const jobs: Chip[][] = [
    at("job", "file, readable"),
    [...at("job", "file, readable"), ...moved(at("job", "data key, plain", "data key, wrapped"), "kms")],
    at("job", "file, encrypted", "data key, plain", "data key, wrapped"),
    at("job", "file, encrypted", "data key, wrapped"),
    [],
    moved(at("job", "file, encrypted", "data key, wrapped"), "storage"),
    at("job", "file, encrypted"),
    allowed ? [...at("job", "file, encrypted"), ...moved(at("job", "data key, plain"), "kms")] : at("job", "file, encrypted"),
    open,
  ];
  const kms: Chip[] = index === 6 ? moved(at("kms", "data key, wrapped"), "job") : index === 7 && !allowed ? at("kms", "refused") : [];
  return [...wrapping, ...kms, ...jobs[index], ...(index === 4 ? moved(stored, "job") : stored)];
}

export const scene: Scene = {
  id: "encryption-and-envelope-keys",
  name: "One zone file, written and read",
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
    { id: "write", label: "Write: the export job" },
    { id: "read", label: "Read: the partner" },
  ],
  steps: base.steps.map((step, i) => ({ ...step, phase: i < 4 ? "write" : "read" })) as typeof base.steps,
};
