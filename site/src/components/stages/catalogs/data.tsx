// The choice table, the estimate, the failures and the follow-ups. Wording is content/claims/e2.md.
import { Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import { overlapChance } from "./rules";

export const Catalogs = () => (
  <Rows
    caption="Two catalogs and when each fits"
    rows={[
      { Choice: "AWS Glue Data Catalog", "Right when": "Your engines run on AWS and already support it", "What to check or pay": "Every writer uses this one catalog and the same lock" },
      { Choice: "A REST catalog", "Right when": "Some engines or vendors cannot use Glue, not even through its Iceberg REST endpoint", "What to check or pay": "A service someone must run or buy" },
    ]}
  />
);

export const Sizes = () => (
  <>
    <p>
      <strong>Estimated, assuming</strong> each writer commits once a minute, each commit window lasts 2 seconds, and starts are independent and spread evenly over the minute. The chance that at least one other window overlaps yours:
    </p>
    <Rows
      caption="Chance of an overlap per commit"
      rows={[2, 5, 10].map((writers) => ({ Writers: String(writers), Working: `1 - (56/60)^${writers - 1}`, Chance: `about ${Math.round(overlapChance(writers) * 100)}%` }))}
      stack={false}
    />
    <p className="mt-4">
      This is not a measured failure rate. An overlap can cost a retry, and for appends the first limit is repeated losses using up the 4 retries, so batch the writers or give them separate tables.
    </p>
    <p className="mt-4">
      The estimate fits appends. The delete job&apos;s window is its whole run, so the first limit it meets is a rerun, not the retries.
    </p>
  </>
);

const BROKEN = [
  [
    "Grants made, everyone still reads",
    "A user with no grant can query the table.",
    "In a planned move, grant on the table, remove IAMAllowedPrincipals, register the S3 location, then change the default settings for new tables.",
  ],
  [
    "Enforcement switched on, jobs fail",
    "Access errors appear after the change.",
    "Grant both Lake Formation and IAM permissions before you revoke the old access.",
  ],
  [
    "A writer retried after an unknown commit",
    "The same batch id is in two snapshots, or rows are doubled.",
    "Check the snapshots for the batch id first. If two load snapshots carry it, pause the load and delete jobs so no other job writes rides. Then, in one new commit, keep one row per ride_id among that batch's rides, taken from the table, never from input. Start the jobs again and run the deletion requests made during the pause. Do not roll back while another job writes: a rollback also undoes its commits.",
  ],
  [
    "Writers on different locks",
    "Rows are missing, or deleted rows are back, after concurrent writes.",
    "Put all writers on one catalog and lock first. Then append again each batch whose id is missing from the current snapshots, checking before snapshots expire and dropping riders on the deletion list. Then rerun the deletion requests made since the second lock was in use.",
  ],
  [
    "Many writers use up the retries",
    "Commit failed errors rise with the number of writers.",
    "Make fewer, larger commits and use fewer writers per table, for example run deletes in the load job's slot.",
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
    "I revoked the Lake Formation grant. Safe?",
    "Check IAMAllowedPrincipals and any direct permission on the storage bucket, because either one still lets them read.",
    "Yes.",
  ],
  [
    "Spark and Athena both write rides. What must match?",
    "One Glue catalog and Glue optimistic locking for both, with an AWS SDK of 2.17.131 or later. Athena supports no other lock, and an older SDK falls back to an in-memory lock.",
    "Each engine handles its own locking.",
  ],
  [
    "The commit call timed out. Rerun?",
    "Find out first whether it committed, by looking for the batch id in the snapshots.",
    "Rerun it.",
  ],
  [
    "Can you update a fact and a dimension together?",
    "Not assumed. Order the two commits, make readers tolerate the gap and say which one goes first.",
    "The catalog handles it.",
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
