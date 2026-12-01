// The two-writer comparison, the sizing, the breakages and the follow-ups. Wording is content/claims/b1.md.
import { Reveal } from "@/components/page/reveal";
import { Simulated } from "@/components/proto/readouts/simulated";
import { BASE, CAP, count, SCALE, vacuumThreshold } from "./rules";

type Way = { method: string; charge: string; final: string; when?: string };

const WAYS: readonly Way[] = [
  { method: "Read, compute in code, write back", charge: "At Read Committed it waits for the refund, then writes its own 80 over it.", final: "80: the refund is lost" },
  { method: "Let the update do the arithmetic", charge: "It waits, then takes 20 off the new 130.", final: "110", when: "the change is simple arithmetic on one row." },
  {
    method: "Lock when you read (FOR UPDATE)",
    charge: "Both writers lock before they read. The charge waits at its read, then reads 130.",
    final: "110",
    when: "you read, decide and then write rows you can name, and expect two writers to meet.",
  },
  {
    method: "Repeatable Read and retry",
    charge: "Its write fails with a concurrent update error. Run again from the start, it reads 130.",
    final: "110 after retry",
    when: "one transaction needs a steady view and you can retry. For rules across rows, use Serializable.",
  },
  {
    method: "Version number",
    charge: "Both writers check and raise it in the update. The charge matches no row, rereads and recomputes.",
    final: "110 after retry",
    when: "a person thinks between the read and the write. Never hold a transaction open for that.",
  },
];

const LABEL = "Refund adds 30, charge takes 20, start 100";

export const TwoWriters = () => (
  <>
    <Simulated />
    <ul aria-label={LABEL} className="mt-2 grid! list-none! gap-2 pl-0!">
      {WAYS.map((w, i) => (
        <li key={w.method} className="min-w-0 rounded-md border border-edge px-3 py-2">
          <p className="m-0! flex flex-wrap items-baseline justify-between gap-x-3">
            <strong data-method="">{w.method}</strong>
            <span className="font-mono text-mono-sm">
              ends at <span data-final="">{w.final}</span>
            </span>
          </p>
          <p className="m-0! mt-1! text-mono-sm">{w.charge}</p>
          {w.when && <p className="m-0! mt-1! text-mono-sm text-muted-foreground">Pick it when {w.when}</p>}
          {i === 0 && <p className="m-0! mt-1! text-mono-sm text-muted-foreground">This is the mistake to avoid.</p>}
        </li>
      ))}
    </ul>
  </>
);

export function VacuumTime() {
  const rows = 10_000_000;
  const perSecond = 1_000;
  const first = vacuumThreshold(rows);
  const lower = vacuumThreshold(rows, 0.01);
  const big = 1_000_000_000;
  return (
    <>
      <p>
        Estimated, assuming {count(rows)} rows and {count(perSecond)} updates a second, each leaving one old version. The PostgreSQL 19 default is {BASE} + {SCALE} x rows, with a cap of {count(CAP)}.
      </p>
      <ul>
        <li>
          Default: {count(first)} old rows, reached in about {Math.round(first / perSecond / 60)} minutes.
        </li>
        <li>
          Scale factor lowered to 0.01 for this table (an example, not advice): {count(lower)}, in about {count(Math.round(lower / perSecond))} seconds.
        </li>
        <li>
          At {count(big)} rows the formula gives {count(BASE + SCALE * big)}, so the cap of {count(CAP)} applies instead.
        </li>
      </ul>
    </>
  );
}

export function IdTime() {
  const perSecond = 1_000;
  const days = (ids: number) => ids / perSecond / 86_400;
  return (
    <p>
      Estimated, assuming {count(perSecond)} transaction IDs a second across the whole server, from an age of zero: 200 million takes about {days(200_000_000).toFixed(1)} days, and two billion about {Math.round(days(2_000_000_000))} days.
    </p>
  );
}

const BROKEN = [
  [
    "A change is overwritten",
    "A rider's balance does not equal the sum of their ledger rows. Check it for each rider, not as one total.",
    "Fix the write with one of the four safe methods, then correct the affected riders from the ledger.",
  ],
  [
    "A session sits open in a transaction",
    "n_dead_tup keeps rising, and pg_stat_activity shows an old backend_xmin.",
    "End the session and set the idle-in-transaction timeout. Plain vacuum can then reuse the space, though the file may not shrink.",
  ],
  [
    "Serialization errors reach users",
    "Errors with code 40001 appear in the application log.",
    "Retry the whole transaction, with a limit and an alert, and keep transactions short.",
  ],
  [
    "Transaction IDs near the limit",
    "PostgreSQL warns that the database must be vacuumed within a number of transactions.",
    "End old and prepared transactions. Check who owns each replication slot, and drop one only if it is abandoned and no live consumer needs it. Then run VACUUM, not VACUUM FULL.",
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
  ["How can a reader avoid waiting for a writer?", "An update adds a row version, and the reader's snapshot picks the one it should see.", "Postgres has no locks."],
  ["Is Read Committed enough?", "Often yes for a one-row change computed inside the update. Not for read, compute in code and write back, or for rules across rows.", "A transaction makes it safe."],
  [
    "Repeatable Read or Serializable?",
    "Both keep one snapshot and can fail, so both need retry. Serializable also catches patterns such as two transactions each deciding from data the other changes.",
    "Serializable locks the tables.",
  ],
  ["Why did the table keep growing after deletes?", "Old versions wait for vacuum, a long transaction can hold them, and plain vacuum reuses space more than it returns it.", "Run VACUUM FULL every night."],
  [
    "What does an extract job see while the app writes?",
    "One statement sees one snapshot. Several statements need Repeatable Read for one consistent view, and a long extract holds back cleanup.",
    "It sees the latest data.",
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
