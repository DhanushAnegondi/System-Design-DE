// B8 tables. Sizes are assumed (content/claims/b8.md); every other number is computed here from them.
// Decimal units: 1 GB = 1,000 MB.
import { Rows } from "@/components/page/data-blocks";

const [RIDES, PAYMENTS, MEMBERS, STATIONS_MB] = [40_000, 30_000, 3_000, 4];
const [PARTITIONS, TARGET, WORKERS, GUEST] = [200, 200, 50, 0.3];

const size = (mb: number) => (mb >= 1000 ? `${(mb / 1000).toLocaleString("en-US", { maximumFractionDigits: 2 })} GB` : `${mb} MB`);

export const FourTables = () => (
  <Rows
    caption="The four tables, sizes assumed"
    stack={false}
    rows={[
      { table: "rides", size: `${size(RIDES)} a day`, "join key": "(start)" },
      { table: "payments", size: size(PAYMENTS), "join key": "ride id" },
      { table: "members", size: size(MEMBERS), "join key": "member id" },
      { table: "stations", size: size(STATIONS_MB), "join key": "station id" },
    ]}
  />
);

export const WhichWay = () => (
  <Rows
    caption="Which way fits"
    rows={[
      { way: "Broadcast hash", "what moves": "a copy of the small table to each worker", "sorted?": "no", "choose it when": "one side fits in one executor's memory" },
      { way: "Shuffle hash", "what moves": "both tables, by key", "sorted?": "no", "choose it when": "one side is too big to copy, but its slices fit" },
      { way: "Sort-merge", "what moves": "both tables, by key", "sorted?": "yes, both sides", "choose it when": "both sides are large" },
    ]}
  />
);

export const SliceSizes = () => (
  <Rows
    caption="Estimated, assuming even keys and shuffled size equal to table size"
    stack={false}
    rows={[
      ["rides", RIDES, PARTITIONS],
      ["payments", PAYMENTS, PARTITIONS],
      ["rides", RIDES * 10, PARTITIONS],
      ["rides", RIDES * 10, (RIDES * 10) / TARGET],
    ].map(([table, mb, partitions]) => ({ data: `${table} ${size(mb as number)}`, partitions: partitions.toLocaleString("en-US"), "each slice": size((mb as number) / (partitions as number)) }))}
  />
);
export const BroadcastCopies = () => (
  <Rows
    caption={`Estimated, assuming ${WORKERS} workers with one copy each`}
    stack={false}
    rows={[STATIONS_MB, 2_000].map((mb) => ({ "table copied": size(mb), "data in copies": size(mb * WORKERS) }))}
  />
);

export const GuestKey = () => {
  const guest = RIDES * GUEST;
  const normal = (RIDES - guest) / PARTITIONS;
  return (
    <Rows
      caption={`Estimated, assuming ${GUEST * 100}% of rides are guest`}
      stack={false}
      rows={[
        { measure: "guest rides", size: size(guest) },
        { measure: "normal slice", size: size(normal) },
        { measure: "guest slice", size: size(guest + normal) },
        { measure: "5 x normal", size: size(5 * normal) },
      ]}
    />
  );
};
