// The counting rule and the sizes of the IoT question, from content/claims/g16.md. Nothing is run: the rows are an
// illustration of the rules, the sizes arithmetic from assumed inputs.

/** `event`: when the sensor measured; `received`: when the cloud saw it. Both in seconds. */
export type Reading = { boot: number; seq: number; value: number; event: number; received: number };

/** One reading every 10 seconds. */
export const EXPECTED = 3600 / 10;
const AHEAD_S = 5 * 60;

/** One sensor-hour: each identity (boot, seq) counts once, the first received copy wins. */
export function hourRow(readings: readonly Reading[]) {
  const kept = new Map<string, number>();
  const conflicting = new Set<string>();
  const accepted = readings.filter((r) => r.event - r.received <= AHEAD_S);
  for (const r of [...accepted].sort((a, b) => a.received - b.received)) {
    const id = `${r.boot}/${r.seq}`;
    const first = kept.get(id);
    if (first === undefined) kept.set(id, r.value);
    else if (first !== r.value) conflicting.add(id);
  }
  const n = kept.size;
  const sum = [...kept.values()].reduce((a, b) => a + b, 0);
  return { n, sum, average: n ? sum / n : null, coverage: `${n} of ${EXPECTED}`, conflicts: conflicting.size };
}

// Sensor s-17, hour 14:00, boot 3; seconds after 14:00. Seq 3 was never received.
export const ILLUSTRATION: Reading[] = [
  { boot: 3, seq: 1, value: -18, event: 0, received: 1 },
  { boot: 3, seq: 2, value: -17, event: 10, received: 11 },
  { boot: 3, seq: 2, value: -17, event: 10, received: 25 },
  { boot: 3, seq: 4, value: -16, event: 30, received: 3630 },
];

const SENSORS = 100_000;
const BYTES = 200;
const REGION = 5_000;
const perSecond = SENSORS / 10;
const bytesPerDay = perSecond * BYTES * 86_400;

export const SIZES = {
  perSecond,
  bytesPerSecond: perSecond * BYTES,
  perDay: perSecond * 86_400,
  bytesPerDay,
  raw90: bytesPerDay * 90,
  kafka7x3: bytesPerDay * 7 * 3,
  hourlyRows: SENSORS * 24,
  /** Late in an hour, the readings of every sensor-hour a recompute may read; and what 5 minutes brought. */
  lateHour: SENSORS * EXPECTED,
  fiveMinutes: perSecond * 300,
  /** One consumer is assumed to take 2,000 readings a second. */
  consumers: perSecond / 2_000,
  backlog: REGION * EXPECTED,
  drainSeconds: EXPECTED / 1,
  duringReplay: perSecond + REGION * 1,
  unpaced: REGION * 100,
};
