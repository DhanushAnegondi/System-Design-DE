// Six questions, each deciding one box of the drawing (content/claims/q2.md). Our method and our design; nothing is run.
import type { ArchIconName } from "@/components/icons/brand-icon";
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

export type Question = {
  box: string;
  name: string;
  icon: ArchIconName;
  ask: string;
  answers: readonly { label: string; draw: string }[];
  /** The answer we assume for the coffee chain. */
  ours: number;
};

export const QUESTIONS: readonly Question[] = [
  {
    box: "load", name: "Loading", icon: "job", ours: 1,
    ask: "Who acts on this, and how old may the number be?",
    answers: [
      { label: "Next morning", draw: "A daily batch job" },
      { label: "In 5 minutes", draw: "A load every minute or so, with an incremental update" },
      { label: "In seconds", draw: "A stream processor, only for that reader" },
    ],
  },
  {
    box: "sales", name: "Sales table", icon: "database", ours: 1,
    ask: "Can a sale change after it is sent?",
    answers: [
      { label: "Never changes", draw: "Add each sale once; skip a resend" },
      { label: "Can change", draw: "One row per sale; an older version never wins" },
    ],
  },
  {
    box: "regions", name: "Shop regions", icon: "store", ours: 0,
    ask: "A shop moves region. Should last month's report change?",
    answers: [
      { label: "Yes, change it", draw: "Only the current region" },
      { label: "No, keep it", draw: "Each region with its valid-from and valid-to date" },
    ],
  },
  {
    box: "closing", name: "Closing a day", icon: "job", ours: 1,
    ask: "How late can a sale arrive?",
    answers: [
      { label: "Seconds late", draw: "A day closes soon after midnight" },
      { label: "Hours late", draw: "A closed day can still change" },
    ],
  },
  {
    box: "size", name: "Size", icon: "service", ours: 0,
    ask: "How much, at the busiest second?",
    answers: [
      { label: "46 a second", draw: "About 46 a second: no part picked for volume" },
      { label: "100 times", draw: "Redo the sizing before you draw" },
    ],
  },
  {
    box: "check", name: "Checking", icon: "alert", ours: 1,
    ask: "What happens if the number is wrong?",
    answers: [
      { label: "A glance", draw: "Warn and show it" },
      { label: "Money paid", draw: "Compare with till day totals; a person holds any gap" },
    ],
  },
];

export const STEPS = [
  { phase: "need", title: "Question 1: freshness", text: "This decides how data is loaded. Flip it; Next puts our answer back." },
  { phase: "need", title: "Question 2: change", text: "This decides what the sales table keeps. We assume a sale can change." },
  { phase: "past", title: "Question 3: history", text: "This decides what region history is kept. Nobody says, so we pick the cheaper." },
  { phase: "past", title: "Question 4: late sales", text: "This decides if a closed day can change. We assume hours of lateness." },
  { phase: "stakes", title: "Question 5: size", text: "This decides if volume picks a part. We assume 46 a second." },
  { phase: "stakes", title: "Question 6: a wrong number", text: "This decides how the number is checked. We assume owners are paid from it." },
  { phase: "board", title: "The drawing we chose", text: "Each box is there because of an answer you can say aloud." },
] as const;

const scene: Scene = {
  id: "clarifying-questions-and-pushback",
  name: "One question, one box",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...STEPS.map((s, i) => ({ id: `step-${i + 1}`, title: s.title, text: s.text, zones: [], at: {} })),
  ],
};

const base = sceneTrace(scene);
export const trace = {
  ...base,
  phases: [
    { id: "need", label: "Freshness and change" },
    { id: "past", label: "History and lateness" },
    { id: "stakes", label: "Size and stakes" },
    { id: "board", label: "Our drawing" },
  ],
  steps: base.steps.map((step, i) => ({ ...step, phase: STEPS[i].phase })) as typeof base.steps,
};
