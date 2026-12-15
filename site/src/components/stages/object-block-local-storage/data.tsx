// The page's tables: the choice, the two estimates computed in rules.ts and the four breaks.
import { Rows } from "@/components/page/data-blocks";
import { count, SIZES } from "./rules";

const three = (question: string, s3: string, ebs: string, local: string) => ({ question, "Amazon S3": s3, "EBS volume": ebs, "instance store": local });

export const Reach = () => (
  <Rows
    caption="Who reaches each store, and what we put there"
    rows={[
      three("Reached by", "a key, through the S3 service", "one instance in the same AZ (the exception: Multi-Attach, one volume on several instances)", "the instance on that host"),
      three("We put there", "ride event files, backups", "the PostgreSQL ride database", "the Spark job's scratch files"),
    ]}
  />
);

export const Survives = () => (
  <Rows
    caption="What each store survives"
    rows={[
      three("Stop", "stays", "stays", "gone"),
      three("Terminate", "stays", "depends on DeleteOnTermination", "gone"),
      three("Plan for losing the AZ", "S3 Standard is designed to sustain it", "single-AZ (default): restore a snapshot elsewhere, later changes not in it; multi-AZ: a synchronous copy in a second AZ", "treat as gone (our rule)"),
      three("Bad overwrite or delete", "earlier version, if versioning is on and it was not deleted by its ID", "a snapshot taken before", "your own other copy"),
    ]}
  />
);

export const SizeRead = () => (
  <Rows
    caption="Reading 500 GiB once from one Amazon EBS gp3 volume, estimated"
    rows={[
      { "volume throughput": "125 MiB/s (included)", "time to read": `about ${count(SIZES.baseSeconds)} s (${SIZES.baseMinutes} minutes)` },
      { "volume throughput": "2,000 MiB/s (provisioned)", "time to read": `about ${count(SIZES.fastSeconds)} s (${SIZES.fastMinutes} minutes)` },
    ]}
  />
);

export const SizeRequests = () => (
  <Rows
    caption="Writing 6,000 ride events a second to Amazon S3, estimated"
    rows={[
      { "how events are stored": "one object for each event", "PUT requests a second": count(SIZES.events) },
      { "how events are stored": "batches of 1,000 events", "PUT requests a second": count(SIZES.batchedPuts) },
    ]}
  />
);

type Failure = readonly [failure: string, notice: string, repair: string];

const FAILURES: readonly Failure[] = [
  ["Server stopped", "after the start, the Spark job's scratch files on instance store are gone and the job cannot continue from them", "run the job again from its input files, which we keep in S3. Whether a rerun doubles output depends on how the job publishes"],
  ["Volume deleted", "after a terminate, the data volume is no longer listed", "restore the latest snapshot you took; later changes are lost unless held elsewhere. Prevent it: set DeleteOnTermination to false for data volumes and check it after launch"],
  ["Two writers, one key", "report/2026-03-01.csv holds one job's content; with versioning, two new versions appear", "restore the right version, while it still exists, and give each writer its own key"],
  ["Plain database snapshot", "only a restore test shows it", "include the write-ahead log and snapshot all file systems at the same time, or use a PostgreSQL-native backup; restore one on a schedule"],
];

export const Breaks = () => (
  <Rows caption="What breaks, how you notice and how you repair it" rows={FAILURES.map(([failure, notice, repair]) => ({ failure, "you notice": notice, "you repair": repair }))} />
);
