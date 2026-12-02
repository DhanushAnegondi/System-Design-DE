// One account's chain from the committed capture, and six walkthrough steps on it: an illustration, our order.
import { sceneTrace, type Frame, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/modeling/saas.json";

export { capture };

type Value = string | number | boolean | null;
export const query = (name: "source_clash" | "unknown_count" | "bus_matrix" | "bus_matrix_swapped" | "mrr" | "mrr_sum_wrong" | "drill_across" | "dim_versions") =>
  capture.queries[name].rows as Value[][];

export const APP = "1004";
export const BILLING = "7004";
/** The account ID both source keys map to. */
export const accountId = query("drill_across").find((r) => r[0] === APP)![6] as number;
export const day = (stamp: Value) => (String(stamp).startsWith("9999") ? "open" : String(stamp).startsWith("0001") ? "start" : String(stamp).slice(0, 10));
export const versions = query("dim_versions")
  .filter((r) => r[1] === APP)
  .map(([key, , from, to, country]) => ({ key: key as number, from: day(from), to: day(to), country: country as string }));
const [first, second] = versions;
export const lookup = capture.time_lookup;
export const md = (date: string) => date.slice(5);

export type Version = { key: number; country: string; span: string };
export type KeyFrame = Frame & { writer: string; map: string[]; versions: Version[]; fact?: { what: string; got: string; key?: number } };

const open: Version = { key: first.key, country: first.country, span: `from ${md(first.from)}` };
const split: Version[] = [
  { ...open, span: `${md(first.from)} to ${md(first.to)}` },
  { key: second.key, country: second.country, span: `from ${md(second.from)}` },
];
const app = `app ${APP}`;
const billing = `billing ${BILLING}`;

const frame = (id: string, title: string, text: string, rest: Pick<KeyFrame, "writer" | "map" | "versions" | "fact">): KeyFrame => ({ id, title, text, zones: [], at: {}, ...rest });
const both = [app, billing];

const frames: KeyFrame[] = [
  frame("ready", "", "", { writer: "identity load", map: [], versions: [] }),
  frame("app", "The app record gets an account ID", `${app} is new, so the load assigns account ID ${accountId} and writes version row ${first.key}.`, { writer: "identity load", map: [app], versions: [open] }),
  frame("billing", "Billing joins the same account", `An approved match says ${BILLING} is the same account, so it maps to ID ${accountId} too.`, { writer: "identity load", map: both, versions: [open] }),
  frame("change", "The profile changes", `A new country from ${second.from} closes row ${first.key} and adds row ${second.key} for the same account.`, { writer: "identity load", map: both, versions: split }),
  frame("boundary", "An invoice finds its version", `Dated exactly ${second.from} 00:00, it belongs to the new version: row key ${lookup.boundary.account_key}.`, {
    writer: "fact load", map: both, versions: split, fact: { what: `invoice at ${md(second.from)} 00:00`, got: `row ${lookup.boundary.account_key}`, key: lookup.boundary.account_key },
  }),
  frame("older", "An older invoice arrives late", `It is dated before the change, so it still gets row key ${lookup.late_old.account_key}.`, {
    writer: "fact load", map: both, versions: split, fact: { what: "older invoice", got: `row ${lookup.late_old.account_key}`, key: lookup.late_old.account_key },
  }),
  frame("again", "A batch is sent again", "Its stored outcomes come back. The run compared the tables before and after: no change.", {
    writer: "identity load", map: both, versions: split, fact: { what: "same batch again", got: capture.identity.rerun.unchanged ? "nothing written" : "changed" },
  }),
];

export const scene: Scene & { frames: KeyFrame[] } = {
  id: "keys-and-conformed-dimensions",
  name: "Keys and conformed dimensions",
  note: "",
  items: [],
  frames,
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "One account" }] };
