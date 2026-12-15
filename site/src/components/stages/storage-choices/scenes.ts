// Four questions asked of four products (content/claims/h2.md, "Compare"). Each question is one phase of the walk, so
// the phase list is the reader's choice and the caption cannot fall behind it. Documented rules and our judgement;
// nothing is run.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { ArchIconName } from "@/components/icons/brand-icon";
import type { Trace } from "@/player/types";
import { count, SIZES } from "./rules";

export const STORES: readonly { name: string; shape: string; icon: ArchIconName }[] = [
  { name: "PostgreSQL", shape: "relational", icon: "postgres" },
  { name: "Amazon DynamoDB", shape: "key-value", icon: "dynamodb" },
  { name: "Amazon DocumentDB", shape: "document", icon: "documentdb" },
  { name: "Snowflake standard table", shape: "analytical", icon: "snowflake" },
];

type Answer = readonly [how: string, touches: string];
type Question = { id: string; label: string; title: string; caption: string; assumed: string; answers: readonly [Answer, Answer, Answer, Answer] };

export const QUESTIONS: readonly Question[] = [
  {
    id: "sell", label: "Sell", title: "Sell seat 14C once",
    caption: "PostgreSQL and DynamoDB can each refuse the second buyer, by a unique rule or a condition on the key.",
    assumed: "Two people click seat 14C for one concert at the same moment.",
    answers: [
      ["A unique rule on concert and seat, both required, refuses a second ticket.", "Booking and ticket, written in one transaction."],
      ["A put on condition that no item has that key rejects the second buyer.", "A key you know. With a booking too, one transaction."],
      ["Possible with transactions.", "We would not pick it for this."],
      ["Not used: it does not enforce a primary key.", "We do not sell seats from it."],
    ],
  },
  {
    id: "session", label: "Session", title: "Fetch a session by its id",
    caption: "You hold the id, so DynamoDB gets one item, and PostgreSQL or DocumentDB can use an index.",
    assumed: "A session is 2 KB, and you know its id.",
    answers: [
      ["Looks the id up in an index.", "The matching row."],
      ["Hashes the id to find where the item is.", `One item: about ${SIZES.sessionUnits} read units, eventually consistent.`],
      ["Looks the id up in an index.", "The matching document."],
      ["Not built for this, in our judgement.", "We would not use it."],
    ],
  },
  {
    id: "page", label: "Event page", title: "Show a concert's page",
    caption: "One record read together: a DocumentDB document, a PostgreSQL jsonb value or a DynamoDB item.",
    assumed: "A rock night lists support acts. An orchestra lists movements.",
    answers: [
      ["A jsonb column, in the same database as the tickets.", "The concert's row."],
      ["Gets the concert's item by its key.", "One item, at most 400 KB."],
      ["Keeps each concert as one document with its own fields.", "One document."],
      ["Not used to serve pages (our choice).", "Nothing."],
    ],
  },
  {
    id: "report", label: "Report", title: "Add up 3 years of revenue",
    caption: "With nothing built for it, Snowflake can read just the columns it needs; the others read whole records.",
    assumed: `20,000,000 tickets of 500 bytes in each store, with no index or precomputed total built for the report.`,
    answers: [
      ["Reads the rows of the table that is selling seats.", `About ${SIZES.wholeGB} GB of whole rows.`],
      ["A Scan of every item, each read at a different moment.", `About ${count(SIZES.scanUnits)} read units, eventually consistent, every run.`],
      ["Reads the collection.", "Every ticket document."],
      ["Reads the columns the report names, from a nightly copy.", `Can be near ${SIZES.neededMB} MB before compression.`],
    ],
  },
];

const scene: Scene = {
  id: "storage-choices",
  name: "Four questions, four stores",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...QUESTIONS.map((q) => ({ id: q.id, title: q.title, text: q.caption, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
export const trace: Trace = {
  ...base,
  phases: QUESTIONS.map((q) => ({ id: q.id, label: q.label })) as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: QUESTIONS[i].id })) as Trace["steps"],
};
