// Seven moments in one visit. An illustration of the rules in content/claims/g18.md; nothing is run.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

export const MOMENTS = [
  { phase: "view", label: "View", title: "A shoe is viewed", text: "Event e1 is kept. The visit now counts at the view step." },
  { phase: "view2", label: "View 2", title: "A second shoe is viewed", text: "Two kept rows, still one visit at the view step." },
  { phase: "add", label: "Add", title: "Added to cart", text: "Event e3 is kept. Live counts one add." },
  { phase: "resend", label: "Resend", title: "The app sends e3 again", text: "No new kept row by day. Live counts it again: 2 adds." },
  { phase: "checkout", label: "Checkout", title: "Checkout starts", text: "Event e4 is kept." },
  { phase: "paid", label: "Paid", title: "Paid, confirmation blocked", text: "The order is in the order database only." },
  { phase: "export", label: "Export", title: "After the export and a rebuild", text: "Orders 1. Capture rate 0 of 1: we missed its confirmation." },
];

const scene: Scene = {
  id: "ecommerce-activity",
  name: "One visit, two counts",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...MOMENTS.map((m) => ({ id: m.phase, title: m.title, text: m.text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
// One phase for each step. The cast is safe: there are always seven.
export const trace: Trace = {
  ...base,
  phases: MOMENTS.map((m) => ({ id: m.phase, label: m.label })) as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: MOMENTS[i].phase })) as Trace["steps"],
};
