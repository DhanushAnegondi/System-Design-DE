// One ride, six ways: what each method brings to the 10:00 pickup. Stated rules applied by hand
// (content/claims/h5.md), not a run.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

export const TIMELINE = [
  ["09:00", "pickup copies r7, fare 4.00"],
  ["09:10", "r7 fare corrected to 3.00"],
  ["09:20", "r7 deleted"],
  ["09:30", "r8 added, fare 2.50"],
  ["10:00", "next pickup"],
] as const;

export type Moment = {
  title: string;
  /** The one sentence under the step controls. */
  text: string;
  method: string;
  arrives: string;
  /** The copy after what arrived is applied. */
  r7: string;
  r8: string;
  saw: "yes" | "no";
  note: string;
};

export const BEFORE = { r7: "4.00", r8: "not copied yet" };

export const MOMENTS: Moment[] = [
  {
    title: "Read everything", method: "Full extract",
    text: "A fresh read of the whole table shows that r7 is gone, but never its 3.00 fare.",
    arrives: "the table as it is now: r8, no r7", r7: "gone", r8: "2.50", saw: "no",
    note: "The read is complete and consistent, and replaces the copy.",
  },
  {
    title: "Polling keeps a deleted ride", method: "Polling on updated_at",
    text: "A deleted row returns nothing to the query, so the copy still says r7 costs 4.00.",
    arrives: "rows newer than the saved point: r8 only", r7: "4.00, wrongly kept", r8: "2.50", saw: "no",
    note: "Here the delete is hard: the row is simply removed.",
  },
  {
    title: "A stream gives the net change", method: "Snowflake standard stream",
    text: "The change and the delete net out: the 4.00 row is deleted, and r8 is inserted.",
    arrives: "delete of the 4.00 row; insert of r8", r7: "gone", r8: "2.50", saw: "no",
    note: "The stream's starting point already holds r7 at 4.00, and nothing has consumed it since.",
  },
  {
    title: "The log has each step", method: "PostgreSQL logical decoding",
    text: "Reading the database's change log shows the 3.00 fare, then the delete.",
    arrives: "r7 updated to 3.00, then deleted; r8 inserted", r7: "gone", r8: "2.50", saw: "yes",
    note: "The table has its primary key, and the log since 09:00 is still there to read.",
  },
  {
    title: "You get what the producer sends", method: "Nightly file or API",
    text: "A complete snapshot taken after r8 shows no r7, and nothing that happened in between.",
    arrives: "a complete snapshot taken after r8 exists", r7: "gone", r8: "2.50", saw: "no",
    note: "The snapshot is verified and replaces the copy. A partial or older one gives another result.",
  },
  {
    title: "Only what the app said", method: "Events",
    text: "With update, delete and create all published and delivered, you see every one of them.",
    arrives: "r7 updated, r7 deleted, r8 created", r7: "gone", r8: "2.50", saw: "yes",
    note: "Applied in order, repeats ignored. If the delete is never published, r7 stays at 3.00.",
  },
];

export const scene: Scene = {
  id: "ingestion-patterns",
  name: "One ride, six ways",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...MOMENTS.map((m, i) => ({ id: `method-${i + 1}`, title: m.title, text: m.text, zones: [], at: {} })),
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "One ride" }] };
