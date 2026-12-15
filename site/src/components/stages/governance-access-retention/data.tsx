// The tables, the estimates, the failures and the follow-ups. Wording is content/claims/e5.md.
import { Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import { deadline, eligibleAt, eventsPerDay, firstExpiryRun, grantRows, roleRows, show, utc } from "./rules";

const n = (value: number) => value.toLocaleString("en-US");

export const Grants = () => (
  <Rows
    caption="One role per job, and what each may do"
    rows={[
      { Role: "Load and sync job roles", "What it may do": "Load writes raw files and rides; the nightly sync alone writes riders and removes a rider once the request is closed" },
      { Role: "Delete job role", "What it may do": "Deletes from rides" },
      { Role: "Maintenance job role", "What it may do": "Rewrites files, expires snapshots, removes orphan files and deletes old object versions by id" },
      { Role: "Read role per job family", "What it may do": "Reads the tables that family needs; a person joins the roles for their job" },
      { Role: "Auditor role", "What it may do": "Reads the logs and no rider data" },
    ]}
  />
);

export const Clocks = () => (
  <Rows
    caption="How long each layer keeps old data, and what ends it"
    rows={[
      { Layer: "Iceberg snapshots", "Old data stays until": "an expiry run removes the snapshot: older than 5 days by default, and never one a branch or tag still references", "What ends it": "our daily run at 02:00, with no tags" },
      { Layer: "Delta Lake files", "Old data stays until": "VACUUM, which is not triggered automatically and keeps unreferenced files 7 days by default", "What ends it": "a VACUUM run. With deletion vectors, DELETE can mark rows without rewriting their files: first run REORG TABLE ... APPLY (PURGE) to rewrite those files, then VACUUM once the retention period has passed since the purge" },
      { Layer: "Snowflake tables", "Old data stays until": "Time Travel ends (1 day by default, up to 90 on Enterprise Edition), then 7 days of Fail-safe on a permanent table", "What ends it": "Fail-safe is not configurable and only Snowflake can recover from it; a transient table has none; a long Time Travel query delays it" },
      { Layer: "S3 object versions", "Old data stays until": "a delete without a version ID, or lifecycle expiry of a current version, only adds a delete marker", "What ends it": "NoncurrentVersionExpiration, or a delete by version ID" },
      { Layer: "Raw files", "Old data stays until": "nothing in table expiry touches them", "What ends it": "our job rewrites them without the rider, or they expire by policy" },
    ]}
  />
);

export const Choices = () => (
  <Rows
    caption="Three choices and what makes each right"
    rows={[
      { Choice: "Grants", "First, when": "A role per job: many people or runs share a task (ours)", "Second, when": "A grant per person: one person needs access no role gives, briefly, and it is logged" },
      { Choice: "Delete", "First, when": "Copy-on-write: the file with the rider's rows must not stay in the current table (ours)", "Second, when": "Merge-on-read: deletes are frequent and a rewrite follows before expiry" },
      { Choice: "Audit logs", "First, when": "Locked: no user may change a log, root included, and logs hold ids, not emails", "Second, when": "Ordinary with validation: personal data may have to leave a log" },
    ]}
  />
);

export const Sizes = () => (
  <>
    <p>
      <strong>Estimated, assuming</strong> 40 analysts, 50 tables, 4 read roles, and 500 queries a day that each read 200 objects, with one data event for each object read.
    </p>
    <Rows
      caption="Rows to review each quarter"
      rows={[
        { Design: "A grant per person per table", Working: "40 x 50", Rows: n(grantRows(40, 50)) },
        { Design: "Four read roles", Working: "4 x 50 + 40 memberships", Rows: n(roleRows(4, 50, 40)) },
      ]}
    />
    <Rows
      caption="Data events at least"
      rows={[
        { Period: "Each day", Working: "500 x 200", Events: n(eventsPerDay(500, 200)) },
        { Period: "In 30 days", Working: "100,000 x 30", Events: n(eventsPerDay(500, 200) * 30) },
      ]}
      stack={false}
    />
    <p className="mt-4">
      That is at least this many events, a floor: each GetObject call is an event and a reader can make more than one per file. Data events are often high-volume and charged.
    </p>
    <Rows
      caption="Our u42 dates, UTC, assuming a daily expiry at 02:00, a 5-day snapshot age and a lifecycle rule that removes old versions after 7 days"
      rows={[
        { Clock: "First expiry run that takes the 08:00 snapshot", Working: "1 Mar 08:00 + 5 days = 6 Mar 08:00, so the next 02:00 run", Date: show(firstExpiryRun(utc(3, 1, 8), 5, 2)) },
        { Clock: "Old versions a 7-day rule frees", Working: "7 Mar 02:00 + 7 days = 14 Mar 02:00, rounded up to midnight", Date: show(eligibleAt(firstExpiryRun(utc(3, 1, 8), 5, 2), 7)) },
        { Clock: "Assumed deadline", Working: "1 Mar 10:00 + 30 days", Date: show(deadline(utc(3, 1, 10), 30)) },
      ]}
    />
  </>
);

const BROKEN = [
  [
    "A month-end tag keeps the old snapshot",
    "The daily check finds the old snapshot still listed after expiry.",
    "Drop the tag, or replace it by copying the aggregate it needed, then expire again.",
  ],
  [
    "A merge-on-read delete leaves the email in a current file",
    "Current data files have delete files attached.",
    "Rewrite those files with rewrite_data_files and delete-file-threshold set to 1, then expire.",
  ],
  [
    "A versioned bucket with no noncurrent expiry",
    "Listing the object versions shows the old ones.",
    "Add the lifecycle rule, and delete the listed versions by id.",
  ],
  [
    "A backfill from raw brings u42 back",
    "The daily check of closed requests finds rows.",
    "Reopen the request, make the backfill drop riders on the deletion list, and expire or rewrite the raw files.",
  ],
  [
    "Data events were never turned on",
    "The auditor's question has no object-read records.",
    "Turn them on for the buckets with rider data, and say plainly that the past cannot be answered from them.",
  ],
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
  [
    "A DELETE finished. Is the data gone?",
    "It is hidden, not removed. Name each clock (old snapshots, old file versions, raw files) and the daily check that confirms none holds the rider.",
    "Yes.",
  ],
  [
    "How do you know who read this table last month?",
    "Say which log, whether it was on, how long it keeps and how late it can be. The S3 record names a role; naming the person needs the engine's query history.",
    "CloudTrail has everything.",
  ],
  [
    "Compliance wants immutable storage and erasure.",
    "Separate them. Lock the audit logs, keep rider data out of the locked bucket, because in compliance mode the retention cannot be shortened.",
    "Turn on Object Lock everywhere.",
  ],
  [
    "A restore is needed after a bad load.",
    "Restore, then delete again every rider on the deletion list, open or closed, in one delete.",
    "Restore only.",
  ],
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

