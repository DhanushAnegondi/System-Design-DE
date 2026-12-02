// The numbers the lesson names (arithmetic from the assumptions stated beside them, content/claims/p21.md 21, 22)
// and its two code cards, kept here because MDX strips the indentation of a template literal.
import { CodeCard, Rows } from "@/components/page/data-blocks";

const POLICY = {
  Version: "2012-10-17",
  Statement: [
    {
      Sid: "RefuseWithoutTLS",
      Effect: "Deny",
      Principal: "*",
      Action: "s3:*",
      Resource: ["arn:aws:s3:::bikeshare-zone-files", "arn:aws:s3:::bikeshare-zone-files/*"],
      Condition: { Bool: { "aws:SecureTransport": "false" } },
    },
  ],
};

export const BucketPolicy = () => (
  <CodeCard lang="json" caption="Bucket policy: refuse any request that does not use TLS">
    {JSON.stringify(POLICY, null, 2)}
  </CodeCard>
);

export const PlainConnections = () => (
  <CodeCard lang="sql" caption="Network connections without TLS: expect no rows">{`SELECT a.usename, a.application_name, a.client_addr
FROM pg_stat_ssl AS s
JOIN pg_stat_activity AS a USING (pid)
WHERE NOT s.ssl
  AND a.client_addr IS NOT NULL;`}</CodeCard>
);

const RECORDS_AN_HOUR = 5_000_000;
const FILES_A_NIGHT = 200;
const WRITES_A_SECOND = 3_000;
const READERS = 3;

const n = (value: number) => Math.round(value).toLocaleString("en-US");
const aSecond = (calls: number) => `about ${n(calls)} a second`;
const aNight = (calls: number) => `${n(calls)} a night`;

export function KeyCalls() {
  const perRecord = RECORDS_AN_HOUR / 3600;
  const row = (design: string, show: (calls: number) => string, calls: number) => ({ "KMS calls for": design, today: show(calls), "at 10 times": show(calls * 10) });
  return (
    <>
      <p>
        Estimated, assuming {n(RECORDS_AN_HOUR)} records that our own code encrypts within one hour, {FILES_A_NIGHT} zone files a night, and no key reuse between them.
      </p>
      <Rows
        caption="KMS calls when our own code encrypts"
        rows={[
          row("a data key per record", aSecond, perRecord),
          row("a data key per zone file", aNight, FILES_A_NIGHT),
          row("partner opens each file once", aNight, FILES_A_NIGHT),
        ]}
      />
    </>
  );
}

export function SseCalls() {
  const reads = WRITES_A_SECOND * READERS;
  return (
    <p>
      Estimated, assuming a busier system that writes {n(WRITES_A_SECOND)} SSE-KMS objects a second, each read by {READERS} consumers, with no S3 Bucket Key: {n(WRITES_A_SECOND)} + {n(reads)} = {n(WRITES_A_SECOND + reads)} calls a second, which is above the 10,000 quota of some Regions.
    </p>
  );
}
