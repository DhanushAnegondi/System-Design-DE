// The split as five states: where every column of the sheet sits. Column names are the sheet's own.
import { sceneTrace, type Frame, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

const frame = (id: string, title: string, text: string): Frame => ({ id, title, text, zones: [], at: {} });

const frames: Frame[] = [
  frame("sheet", "One wide sheet", "Every fact about a ride sits in one row."),
  frame("stations", "Stations and zones leave", "Station name and zone ID follow the station ID. The zone name follows the zone ID."),
  frame("members", "Members and plans leave", "Email and name follow the member ID. Plan name and fee follow the plan ID."),
  frame("bikes", "Bikes leave", "Bike type follows the bike ID. A ride keeps IDs, two times and its fare."),
  frame("copy", "A copy for analysts", "A load job copies station and zone names into dim_station. The app's tables stay split."),
];

export const scene: Scene = {
  id: "source-models-and-normalization",
  name: "Splitting the ride sheet",
  note: "",
  items: [],
  frames,
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "The split" }] };
