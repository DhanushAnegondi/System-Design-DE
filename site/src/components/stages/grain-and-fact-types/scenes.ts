// Five events and the rows they leave: an illustration. Values come from two captures; the order is ours.
import { sceneTrace, type Frame, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import { bikeShare, capture, cells, q } from "./data";
import type { Fact, Moment } from "./stage";

const [ride, , , , , fare] = cells(q.transaction_sample.rows)[0];
// The step is the ride's end, so the row shows ended_at, from the bike-share capture of the same ride.
const ended = String(bikeShare.tables.fct_ride.sample_rows.find((r) => r[0] === ride)![7]);
const nights = bikeShare.tables.fct_station_day.sample_rows.slice(0, 2);
const [repair, pickedUp] = capture.milestones.first.returned[0];
const day = (key: number) => `${String(key).slice(4, 6)}-${String(key).slice(6)}`;

const none: Record<Fact, string[]> = { fct_ride: [], fct_station_day: [], fct_bike_repair: [], fct_dock_turnaway: [] };
const first = { ...none, fct_ride: [`${ride}  ends ${ended.slice(11, 16)}  EUR ${fare}`] };
const night = { ...first, fct_station_day: nights.map(([date, station, bikes]) => `${day(date)}  station key ${station}  bikes ${bikes}`) };
const reported = { ...night, fct_bike_repair: [`${repair}  picked_up_at empty`] };
const picked = { ...reported, fct_bike_repair: [`${repair}  picked up ${pickedUp.slice(5, 16)}`] };
const turned = { ...picked, fct_dock_turnaway: ["schematic: keys and a time"] };

export const moments: Moment[] = [
  { rows: none },
  { rows: first, event: "fct_ride" },
  { rows: night, event: "fct_station_day" },
  { rows: reported, event: "fct_bike_repair" },
  { rows: picked, event: "fct_bike_repair" },
  { rows: turned, event: "fct_dock_turnaway" },
];

const frame = (id: string, title: string, text: string): Frame => ({ id, title, text, zones: [], at: {} });
const frames: Frame[] = [
  frame("ready", "Nothing yet", ""),
  frame("ride", "A ride is completed", "The ride fact gets one row, with its fare."),
  frame("midnight", "Midnight", "Each station is counted and gets one row for that night. Two sample rows are shown."),
  frame("reported", "A bike is reported broken", "The repair row goes in now, with its later times still empty."),
  frame("pickup", "The bike is picked up", "Same repair, same row. The pickup time is filled in."),
  frame("turned", "A rider is turned away", "There is nothing to measure. The row holds keys and a time."),
];

export const scene: Scene = {
  id: "grain-and-fact-types",
  name: "Rows as events happen",
  note: "",
  items: [],
  frames,
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "Events" }] };
