// Every number the page shows for its one table, from the sheet's assumed inputs (content/claims/e4.md claims 8, 13).
const TABLE_MB = 2_000_000; // 2 TB uncompressed
const BLOCK_MB = 200; // assumed average micro-partition
const DAYS = 730;
const RIDERS = 500_000;
const total = TABLE_MB / BLOCK_MB;

export const SIZES = {
  total,
  days: DAYS,
  oneDay: Math.round(total / DAYS),
  thirtyDays: Math.round((30 * total) / DAYS),
  riderMB: TABLE_MB / RIDERS,
  ridersPerBlock: BLOCK_MB / (TABLE_MB / RIDERS),
  dailyGB: Math.round((TABLE_MB / 1000 / DAYS) * 100) / 100,
  twiceTotal: 2 * total, // twice the days at the same bytes a day
};

export const count = (n: number) => n.toLocaleString("en-US");
