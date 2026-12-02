// Three things that can happen to the server (content/claims/h3.md claims 4 and 5). Each is one phase of the walk, so
// the phase list is the reader's switch. Documented behaviour; nothing is run.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { ArchIconName } from "@/components/icons/brand-icon";
import type { Trace } from "@/player/types";

export const STORES: readonly { name: string; kind: string; icon: ArchIconName }[] = [
  { name: "Amazon S3", kind: "object", icon: "s3" },
  { name: "Amazon EBS volume", kind: "block", icon: "ebs" },
  { name: "EC2 instance store", kind: "local disk", icon: "store" },
];

export type State = "kept" | "gone" | "depends on a setting";
type Fate = readonly [state: State, why: string];
type Happening = { id: string; label: string; title: string; caption: string; fates: readonly [Fate, Fate, Fate] };

const OBJECT: Fate = ["kept", "The objects are held by the S3 service, not by your server."];

export const HAPPENINGS: readonly Happening[] = [
  {
    id: "reboot", label: "Reboot", title: "The server restarts",
    caption: "After a reboot, all three still hold their data.",
    fates: [
      OBJECT,
      ["kept", "The volume persists independently of the server's running life."],
      ["kept", "The data persists through a reboot."],
    ],
  },
  {
    id: "stop", label: "Stop", title: "The server is switched off",
    caption: "After a stop, the instance store data is gone; the volume and the objects remain.",
    fates: [
      OBJECT,
      ["kept", "The volume persists independently of the server's running life."],
      ["gone", "The data does not persist after a stop, and the same goes for hibernate."],
    ],
  },
  {
    id: "terminate", label: "Terminate", title: "The server is deleted",
    caption: "After a terminate, the EBS volume follows its DeleteOnTermination setting.",
    fates: [
      OBJECT,
      ["depends on a setting", "DeleteOnTermination decides, volume by volume. A data volume attached at launch with the command-line tool is deleted by default."],
      ["gone", "The data does not persist after a terminate."],
    ],
  },
];

const scene: Scene = {
  id: "object-block-local-storage",
  name: "Reboot, stop, terminate",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...HAPPENINGS.map((h) => ({ id: h.id, title: h.title, text: h.caption, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
export const trace: Trace = {
  ...base,
  phases: HAPPENINGS.map((h) => ({ id: h.id, label: h.label })) as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: HAPPENINGS[i].id })) as Trace["steps"],
};
