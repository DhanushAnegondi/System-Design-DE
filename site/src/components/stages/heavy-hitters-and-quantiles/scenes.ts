import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/p33.json";

export { capture };
export const whole = (value: number) => value.toLocaleString("en-US");
export const ms = (value: number) => value.toFixed(2);
export const { toy, frequencies, quantiles } = capture;
export const upperDigest = quantiles.rows.find((row) => row.q === 0.99 && row.compression === 160)!;

export const emptyGrid = Array.from({ length: toy.depth }, () => Array<number>(toy.width).fill(0));
const [first] = toy.frames;
const collision = toy.frames[3];
const final = toy.frames[toy.n - 1];

export const STEPS = [
  {
    phase: "count",
    title: "Hash a hashtag",
    text: `${first.tag} adds one in columns ${first.columns.join(", ")} across the four rows.`,
    frame: first,
    mode: "update",
  },
  {
    phase: "count",
    title: "Read the least crowded counter",
    text: `${collision.tag} shares two cells with #rain. The other rows still give the true count of ${collision.rain_exact}.`,
    frame: collision,
    mode: "rain",
  },
  {
    phase: "count",
    title: "Collisions reach every row",
    text: `After ${toy.n} events the minimum for #rain is ${Math.min(...final.rain)}. Conservative updates give ${final.rain_conservative}.`,
    frame: final,
    mode: "rain",
  },
  {
    phase: "rank",
    title: "Keep three candidates",
    text: `${toy.exact.map(([tag]) => tag).join(", ")} each appeared ${toy.exact[0][1]} times, and the heap holds all three. Collisions read ${toy.heap.filter(([count]) => count > toy.exact[0][1]).map(([, tag]) => tag).join(" and ")} as ${toy.heap[0][0]}, which breaks a real tie.`,
    frame: final,
    mode: "heap",
  },
  {
    phase: "latency",
    title: "Sort centroids by mean",
    text: "Each partition summarizes ten latencies. A centroid holds a mean and the number of samples it represents.",
    frame: null,
    mode: "centroids",
  },
  {
    phase: "latency",
    title: "Merge by weight",
    text: `The two lowest-latency centroids combine into ${ms(toy.digests[2][0][0])} ms with weight ${toy.digests[2][0][1]}.`,
    frame: null,
    mode: "merge",
  },
  {
    phase: "latency",
    title: "Read the global p99",
    text: `Now all ${whole(frequencies.total)} latencies: the merged digest gives ${ms(upperDigest.estimate)} ms. Exact is ${ms(upperDigest.exact)} ms.`,
    frame: null,
    mode: "p99",
  },
] as const;

const scene: Scene = {
  id: "heavy-hitters-and-quantiles",
  name: "Count hashtags and merge latencies",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...STEPS.map((step, i) => ({ id: `${step.phase}-${i + 1}`, title: step.title, text: step.text, zones: [], at: {} })),
  ],
};
const base = sceneTrace(scene);
export const trace = {
  ...base,
  phases: [
    { id: "count", label: "Count" },
    { id: "rank", label: "Rank" },
    { id: "latency", label: "Latency" },
  ],
  steps: base.steps.map((step, i) => ({ ...step, phase: STEPS[i].phase })) as typeof base.steps,
};
