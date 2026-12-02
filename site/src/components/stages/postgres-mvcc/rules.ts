// The page's arithmetic. Settings are the PostgreSQL 19 documented defaults (content/claims/b1.md, claim 19).
export const BASE = 50;
export const SCALE = 0.2;
export const CAP = 100_000_000;

/** Updated or deleted rows after which a table is eligible for autovacuum, PostgreSQL 19. */
export const vacuumThreshold = (rows: number, scale = SCALE) => Math.min(CAP, Math.round(BASE + scale * rows));

export const count = (value: number) => Math.round(value).toLocaleString("en-US");
