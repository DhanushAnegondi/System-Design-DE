import type { Trace } from "@/player/types";

/**
 * The trace as a client component takes it. `final` is what load.ts checks the steps against; the player
 * folds the steps itself and nothing in the browser reads it, yet it was a quarter of each page's trace.
 */
export const forClient = (trace: Trace): Trace => ({ ...trace, final: { files: {}, pointers: {}, rows: {} } });

/**
 * The captured views as a block takes them. Of a read's result it uses what was planned or which version was
 * read, never the rows that came back, and it draws a data file's rows from rows/, never from the files.json
 * that lists it: both are for the boards, which the server draws.
 */
export const blockViews = (views: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(views).flatMap(([ref, view]) => {
      if (ref.endsWith("/files.json")) return [];
      if (ref.startsWith("rows/") || typeof view !== "object" || view === null || !("rows" in view)) return [[ref, view]];
      return [[ref, Object.fromEntries(Object.entries(view).filter(([key]) => key !== "rows"))]];
    }),
  );
