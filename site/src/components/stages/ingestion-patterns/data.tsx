// The page's comparisons and its sizing arithmetic. The wording of each is content/claims/h5.md.
import Link from "next/link";
import { Reveal } from "@/components/page/reveal";
import { Simulated } from "@/components/proto/readouts/simulated";

const TEN = [
  ["Full extract, copy replaced", "r7 gone, r8 at 2.50. Never saw 3.00."],
  ["Polling, hard delete", "r7 still at 4.00, which is wrong. r8 at 2.50. Never saw 3.00."],
  ["Snowflake standard stream", "A delete of the 4.00 row and an insert of r8. Never saw 3.00."],
  ["PostgreSQL logical decoding", "r7 updated to 3.00 and then deleted, r8 inserted. Saw 3.00."],
  ["File or API, full snapshot replaces the copy", "r7 is not in it, r8 is. No 3.00."],
  ["Events, all three delivered in order", "r7 updated and deleted, r8 created. Saw 3.00."],
] as const;

export const TenOClock = () => (
  <>
    <Simulated />
    <ul aria-label="What each method knows at 10:00">
      {TEN.map(([method, knows]) => (
        <li key={method}>
          <strong>{method}:</strong> {knows}
        </li>
      ))}
    </ul>
  </>
);

type Way = { method: string; page: string; miss: string; repeat: string; restart: string; work: string };

const way = (method: string, page: string, miss: string, repeat: string, restart: string, work: string): Way => ({ method, page, miss, repeat, restart, work });

/** One card a method, side by side on a wide screen and stacked on a phone. */
function Choice({ label, ways }: { label: string; ways: readonly Way[] }) {
  return (
    <ul aria-label={label} className="mt-4 grid! list-none! gap-2 pl-0! sm:grid-cols-3">
      {ways.map((w) => (
        <li key={w.method} className="min-w-0 rounded-md border border-edge px-3 py-2">
          <Link href={`/concepts/${w.page}/`} prefetch={false} className="inline-block py-1 text-name underline underline-offset-4">
            {w.method}
          </Link>
          <dl className="text-mono-sm [&_dd]:inline [&_dt]:inline [&_dt]:text-muted-foreground">
            {([["can miss", w.miss], ["can repeat", w.repeat], ["restart at", w.restart], ["source team", w.work]] as const).map(([term, value]) => (
              <div key={term} className="mt-1">
                <dt>{term}: </dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ul>
  );
}

export const ChooseDatabase = () => (
  <Choice
    label="Collecting from a database"
    ways={[
      way("Full extract", "full-and-incremental-loads", "values between two reads", "every row, if you append", "none, or a staging cursor", "allow a full read"),
      way("Polling", "full-and-incremental-loads", "deletes, in-between values, late commits", "rows read again by an overlap", "the watermark", "keep a reliable changed-at column"),
      way("CDC", "cdc-wal-debezium", "history no longer held; steps a standard stream nets out", "recent changes after a crash", "stream or log position", "give log access, name an owner"),
    ]}
  />
);

export const ChooseHanded = () => (
  <Choice
    label="Data handed to you"
    ways={[
      way("Files", "readiness-markers-and-triggers", "a corrected or failed file under its old name", "a name loaded again after its record expires", "record of files loaded", "rename every correction"),
      way("APIs", "circuit-breaker", "rows when pages shift", "rows when pages shift", "cursor, page token or offset", "offer paging, ideally a stable cursor"),
      way("Events", "windowed-deduplication", "what was never published, or retention removed", "a message sent or read twice", "the offset", "publish each change with an ID"),
    ]}
  />
);

const BROKEN = [
  ["Polling misses hard deletes", "A key comparison finds rows only in the copy.", "Mark them deleted only from a complete, consistent snapshot. Ask for soft deletes or move to CDC."],
  ["CDC reader down, log grows", "The slot stops advancing and the source disk rises.", "Restart it. If you drop the slot to save the source, apply the recovery rule below: the changes in between are lost unless a log or archive you kept has them."],
  ["Corrected file keeps its name", "Source and copy differ, and the pipe shows no new load.", "Follow the corrected files steps below: a new name, and apply only a newer version."],
  ["Offset paging skips rows", "A comparison with the source finds keys missing.", "Use a stable cursor or snapshot if offered. Else overlap, write by key and version, and reconcile."],
  ["Consumer down past retention", "Its offset is older than the oldest kept message.", "Rebuild from a source with a matching offset per partition, or a checked archive, as in the recovery rule below. With neither, report what is lost."],
] as const;

export const Failures = () => (
  <>
    {BROKEN.map(([what, notice, repair]) => (
      <Reveal key={what} label={what}>
        <p>You notice: {notice}</p>
        <p>Repair: {repair}</p>
      </Reveal>
    ))}
  </>
);

const ASKED = [
  ["Why not CDC for everything?", "It needs access to the source's log, an owner for the slot or reader, and a first snapshot. A small table does not repay that.", "CDC is always best."],
  ["CDC or application events?", "CDC shows what changed in tables; events show what the app means. An outbox ties them to one commit.", "They are the same."],
  ["How do you know you lost nothing?", "Comparing keys and values with the source proves the state at one moment only: a missed update and delete can leave the same result. To check every event arrived, you need source sequence numbers or offsets with no gaps.", "Row counts match."],
  ["The partner offers only offset paging. Now what?", "Stable sort, overlap, write by key and version, reconcile. None alone guarantees coverage, so ask for a cursor or snapshot.", "Page faster."],
  ["Streaming or files?", "The freshness someone needs and the volume decide. Files are fine if minutes are fine.", "Streaming is modern."],
] as const;

export const FollowUps = () => (
  <>
    {ASKED.map(([question, strong, weak]) => (
      <Reveal key={question} label={question}>
        <p>Strong: {strong}</p>
        <p>Weak: {weak}</p>
      </Reveal>
    ))}
  </>
);

const number = (value: number) => Math.round(value).toLocaleString("en-US");

export function LogHeld() {
  const mbPerSecond = 2;
  const hours = 60;
  const gbPerHour = (mbPerSecond * 3600) / 1000;
  return (
    <p>
      Estimated, assuming {mbPerSecond} MB of log a second: a stopped reader holds {gbPerHour} GB an hour, and {number(gbPerHour * hours)} GB over {hours} hours.
    </p>
  );
}

export function FileSizes() {
  const gbPerHour = 10;
  const mbPerMinute = (gbPerHour * 1000) / 60;
  return (
    <p>
      Estimated, assuming {gbPerHour} GB of compressed files an hour: a minute gathers about {number(mbPerMinute)} MB, inside the suggested range. At ten times the volume it gathers about {((mbPerMinute * 10) / 1000).toFixed(1)} GB, so plan several files a minute.
    </p>
  );
}

export function ApiTime() {
  const records = 3_000_000;
  const page = 1000;
  const perSecond = 5;
  const requests = records / page;
  const minutes = requests / perSecond / 60;
  const long = minutes * 100;
  return (
    <p>
      Estimated, assuming {number(records)} records at {number(page)} a page and a steady {perSecond} requests a second: {number(requests)} requests, so the request limit alone means at least {minutes} minutes, before any latency or processing. Ten times the data is {minutes * 10} minutes, and a hundred times is about {Math.floor(long / 60)} hours {long % 60} minutes.
    </p>
  );
}
