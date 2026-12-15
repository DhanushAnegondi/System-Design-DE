// The page's two choice tables (our judgement, content/claims/p24.md "Which one") and its sizing arithmetic (claims 15
// and 20, 22), worked here from the assumptions the sentences state.
import { Rows } from "@/components/page/data-blocks";

const choice = (side: string, use: string, why: string) => ({ "The other side": side, Use: use, "Why this one": why });

export const CredentialChoice = () => (
  <Rows
    caption="Which credential"
    rows={[
      choice("same cloud (S3)", "platform identity", "no secret to store or rotate"),
      choice("our CI pipeline", "federation", "a stored key lasts until someone changes it"),
      choice("RDS database", "IAM database token", "no password, if each new connection can be signed; costs database memory"),
      choice("password or key only", "secret manager, with rotation", "the partner accepts no identity"),
      choice("cannot federate", "key pair in the secret manager", "still a long-lived secret"),
    ]}
  />
);

const rotates = (kind: string, when: string, price: string) => ({ Rotation: kind, "Pick it when": when, Price: price });

export const RotationChoice = () => (
  <Rows
    caption="Which rotation"
    rows={[
      rotates("single user", "logins are one-off or typed by a person, and the program retries a failed sign-in", "a short window of refused new connections, longer if rotation stops"),
      rotates("alternating users", "a service must keep connecting", "a second user whose permissions must match, and a stored superuser login to clone it; one rotation does not retire the old password"),
    ]}
  />
);

const WORKERS = 1_000;
const RECORDS_A_SECOND = 20;
const QUOTA = 10_000;
const JOB_HOURS = 3;
const SESSION_HOURS = 1;

const n = (value: number) => value.toLocaleString("en-US");

export function ScaleMath() {
  const uncached = WORKERS * RECORDS_A_SECOND;
  return (
    <ul>
      <li>
        Estimated, assuming {n(WORKERS)} worker processes, all in one AWS account and Region, that each load {RECORDS_A_SECOND} records a second: reading the secret for every record is {n(uncached)} reads a second, {uncached / QUOTA} times that account&apos;s quota of {n(QUOTA)} a second there, which AWS lists as not adjustable. The uncached design exceeds it; another limit may be reached first.
      </li>
      <li>
        With one successful refresh per worker per hour, the long-run average is about {(WORKERS / 3600).toFixed(2)} reads a second. Yet if all {n(WORKERS)} workers restart in the same second, that second still carries {n(WORKERS)} reads. Count other callers and the extra reads after failed sign-ins against the same quota.
      </li>
      <li>
        A {JOB_HOURS}-hour job on sessions of at most {SESSION_HOURS} hour needs at least {JOB_HOURS / SESSION_HOURS} sessions.
      </li>
    </ul>
  );
}
