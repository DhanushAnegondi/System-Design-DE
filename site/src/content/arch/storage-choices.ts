// H2 production board. Our design from content/claims/h2.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "storage-choices",
  workflow: [
    { icon: "postgres", title: "Sell the seat" },
    { icon: "dynamodb", title: "Find the session" },
    { icon: "documentdb", title: "Show the concert" },
    { icon: "snowflake", title: "Report the revenue" },
  ],
  scale: "A small start needs less: PostgreSQL alone holds bookings, sessions and event pages, and the report runs on it at night.",
  endsOnNodes: true,
  tiers: [
    { label: "Apps", nodes: ["app", "organiser"] },
    { label: "Requests", nodes: ["api", "events"] },
    { label: "Selling", nodes: ["orders", "sessions"] },
    { label: "Copy", nodes: ["export"] },
    { label: "Reporting", nodes: ["sales", "dashboards"] },
  ],
  nodes: [
    { id: "app", icon: "web", name: "Ticket web app", role: "visitors", job: "Sends each visitor's requests: pick a seat, open a concert page.", at: [0, 0], cards: ["postgres--pg16-unique-constraint"] },
    { id: "organiser", icon: "web", name: "Organiser app", role: "event staff", job: "Writes each concert's description.", at: [0, 1], cards: ["aws--documentdb-nested-documents"] },
    { id: "api", icon: "api", name: "Booking API", role: "sells and serves", job: "Writes bookings, tickets and venues, keeps sessions by id, and reads concert page content.", at: [1, 0], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "events", icon: "documentdb", name: "Event page database", role: "Amazon DocumentDB", job: "One document for each concert, with the fields that concert has.", at: [1, 1], cards: ["aws--documentdb-mixed-shapes"] },
    { id: "orders", icon: "postgres", name: "Booking database", role: "PostgreSQL", job: "Owns bookings, tickets and venues. A unique rule refuses a second ticket for one seat.", at: [2, 0], cards: ["postgres--pg16-unique-constraint"] },
    { id: "sessions", icon: "dynamodb", name: "Session table", role: "Amazon DynamoDB", job: "One item for each session id. The app checks the expiry on every read.", at: [2, 1], cards: ["aws--dynamodb-ttl-deletes-late"] },
    { id: "export", icon: "airflow", name: "Nightly export job", role: "Apache Airflow", job: "Reads the tickets with their venues, loads staging, and replaces the report table once the counts match.", at: [3, 0], cards: ["airflow--max-active-runs-per-dag"] },
    { id: "sales", icon: "snowflake", name: "Sales tables", role: "Snowflake", job: "A staging table for each run, and the report table with its \"data as of\" time.", at: [4, 0], cards: ["snowflake--columnar-scans-referenced-columns"] },
    { id: "dashboards", icon: "web", name: "Dashboards", role: "finance", job: "Reads revenue totals and \"data as of\" in one query.", at: [4, 1], cards: ["snowflake--read-committed-statement-view"] },
  ],
  // The order matters to the router. Each arrow points the way the data moves.
  edges: [
    { from: "app", to: "api", label: "requests", kind: "data" },
    { from: "organiser", to: "events", label: "pages", kind: "data" },
    { from: "events", to: "api", kind: "data" },
    { from: "api", to: "orders", kind: "data" },
    { from: "api", to: "sessions", kind: "data" },
    { from: "orders", to: "export", kind: "data" },
    { from: "export", to: "sales", kind: "data" },
    { from: "sales", to: "dashboards", kind: "data" },
  ],
};

export default topic;
