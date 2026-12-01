// The tables of the question: Sam's records, the sizing from rules.ts, the data model and the faults.
import { Rows } from "@/components/page/data-blocks";
import { Simulated } from "@/components/proto/readouts/simulated";
import { SAM, sizes } from "./rules";

const count = (n: number) => n.toLocaleString("en-US");

export const SamRecords = () => (
  <>
    <Simulated />
    <Rows
      stack={false}
      caption="Sam's four source records (phones shortened)"
      // Two columns: an email and a phone side by side do not fit a phone.
      // The order a person would list them; the stage shows the order they arrive in.
      rows={["S1", "A7", "H3", "B9"].map((key) => {
        const r = SAM.find((s) => s.key === key)!;
        return { record: `${r.system} ${r.key}`, "email, verified phone": [r.email, r.phone].filter(Boolean).join(", ") };
      })}
    />
  </>
);

const today = sizes(1);
const tenfold = sizes(10);
const row = (quantity: string, write: (s: typeof today) => string) => ({ quantity, today: write(today), "10 times": write(tenfold) });

export const Matching = () => (
  <Rows
    stack={false}
    caption="Estimated: today and with 10 times the records"
    rows={[
      row("Source records", (s) => count(s.records)),
      row("All pairs", (s) => (s.pairs < 1e15 ? `${Math.round(s.pairs / 1e12)} trillion` : `${(s.pairs / 1e15).toFixed(1)} quadrillion`)),
      row("Identifiers", (s) => count(s.identifiers)),
      row("Customers", (s) => count(s.customers)),
    ]}
  />
);

export const Daily = () => (
  <Rows
    stack={false}
    caption="Estimated: one day of changes and a full republish"
    rows={[
      row("Changed", (s) => count(s.changed)),
      row("Regrouped", (s) => count(s.regrouped)),
      row("Republish", (s) => (s.republishSeconds < 2 * 3600 ? `about ${Math.round(s.republishSeconds / 60)} minutes` : `about ${(s.republishSeconds / 3600).toFixed(1)} hours`)),
    ]}
  />
);

// Two columns: three do not fit a phone without breaking every word.
const table = (caption: string, rows: [string, string][]) => <Rows stack={false} caption={caption} rows={rows.map(([name, one]) => ({ table: name, "one row, and its key": one }))} />;

export const StateTables = () =>
  table("Records and identity", [
    ["change_raw", "A change from a source, with its load time. No key: append only."],
    ["source_record", "A record's current state, deletes included, and when first seen. Key: source, source_key."],
    ["identifier", "A cleaned identifier of a record. Key: source, source_key, type, value."],
    ["identity_map", "The customer a record belongs to. Key: source, source_key."],
    ["customer_id", "An id ever issued, its anchor and target. Key: customer_id."],
  ]);

export const OutputTables = () =>
  table("Output and control", [
    ["golden", "A live customer's chosen values and their origin. Key: customer_id."],
    ["outbox", "A change to publish. Key: batch_no, customer_id."],
    ["control lists", "A listed value, blocked key or recheck. Key: its value. A conflict: record, version, content."],
  ]);

// Two columns: stacked or three, these run longer on a phone.
const faults = (caption: string, rows: [string, string, string][]) => (
  <Rows stack={false} caption={caption} rows={rows.map(([fault, notice, repair]) => ({ fault, "notice, then repair": `${notice}. Repair: ${repair}.` }))} />
);

export const MatchFaults = () =>
  faults("Matching faults", [
    ["Strangers joined", "A group over 10 records (a family or shop phone), listed after each run, or a report of another's order", "split them (below) and tell whoever owns privacy"],
    ["One person split", "Support finds two profiles; a sample shows one name and postcode unjoined", "add evidence (below)"],
    ["Erased person back", "A search by blocked key finds rows", "the procedure drops them; a hit under a new key is a new record to review"],
  ]);

export const RunFaults = () =>
  faults("Pipeline faults", [
    ["Procedure fails", "The last success grows old", "fix and resume; the stream position had not moved"],
    ["Stream stale", "It reports stale; unread changes are lost", "replay from raw (below)"],
    ["Publisher crashes", "A batch stays unfinished", "restart it; it resends"],
  ]);
