// The same 300 rides in three orders, and which of the 6 files each filter opens. Ranges and opened files come from
// the captured planning run (data/patterns/p26); the order of the eight reads is ours (content/claims/p26.md).
import capture from "@/generated/patterns/p26.json";
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

export type Order = keyof typeof capture.layouts;
export const ORDER: Record<Order, string> = { arrival: "as they arrived", rider: "sorted by rider", day_rider: "by day, then rider" };

type Filter = "day" | "r007" | "fare" | "both";
const SAID: Record<Filter, string> = { day: "day is 03-01", r007: "rider is r007", fare: "fare is 12", both: "03-01 and r007" };

const short = (day: string) => day.slice(5);
const outside = (value: string, [low, high]: string[]) => value < low || value > high;

type Bounds = (typeof capture.layouts)["arrival"]["files"][number]["bounds"];

/** The word the reader sees under a file: why its range does or does not rule it out. */
function why(filter: Filter, bounds: Bounds, opened: boolean) {
  const value = { day: "03-01", r007: "r007", fare: "12", both: "both" }[filter];
  if (opened) return `opened: may hold ${value}`;
  const dayOut = filter !== "r007" && outside("2026-03-01", bounds.ride_day);
  return dayOut ? "skipped: not 03-01" : "skipped: r007 not here";
}

/** Each file's two ranges and, once a filter is asked, whether it is opened. */
export function filesOf(order: Order, filter?: Filter) {
  const { files, filters } = capture.layouts[order];
  const opened = filter ? filters[filter].opened : [];
  return files.map(({ bounds }, i) => {
    const [first, last] = bounds.ride_day.map(short);
    const open = opened.includes(i);
    return {
      number: i + 1,
      open,
      lines: [
        // A fare read shows the fare range, the one that decides.
        filter === "fare" ? `fare ${bounds.fare[0]} to ${bounds.fare[1]}` : first === last ? `day ${first}` : `days ${first} to ${last}`,
        `riders ${bounds.rider_id[0]} to ${bounds.rider_id[1]}`,
      ],
      why: filter ? why(filter, bounds, open) : "",
    };
  });
}

const moment = (order: Order, filter: Filter, title: string, text: string) => {
  const read = capture.layouts[order].filters[filter];
  return { order, filter, title, text, said: SAID[filter], open: read.opened.length, rows: read.opened_rows };
};

export const MOMENTS = [
  moment("arrival", "day", "As they arrived: one day", "The files were written in time order, so only two can hold 1 March. The other four are never opened."),
  moment("arrival", "r007", "As they arrived: one rider", "Every file runs from rider r001 to r050, so none can be ruled out. All six are opened to find 6 rides."),
  moment("rider", "r007", "Sorted by rider: one rider", "Each file now holds a narrow run of riders, and only the first can hold r007."),
  moment("rider", "day", "Sorted by rider: one day", "Each file now mixes all three days, so the day filter opens all six. That is the price."),
  moment("day_rider", "day", "By day, then rider: one day", "Day comes first in the order, so each file holds one day again."),
  moment("day_rider", "r007", "By day, then rider: one rider", "Riders are narrow only inside a day, so one file on each of the three days is opened."),
  moment("day_rider", "fare", "By day, then rider: one fare", "No order follows the fare, so every file's range covers 12 and all six are opened."),
  moment("day_rider", "both", "One rider on one day", "Day and rider together leave a single file, which holds the 2 rides asked for."),
];

export const scene: Scene = {
  id: "sorting-and-metadata-pruning",
  name: "Which files a filter opens",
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
    { id: "arrival", label: "As they arrived" },
    { id: "rider", label: "Sorted by rider" },
    { id: "day_rider", label: "Day, then rider" },
  ],
  steps: base.steps.map((step, i) => ({ ...step, phase: MOMENTS[i].order })) as typeof base.steps,
};
