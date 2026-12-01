import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const statuses = ["draft", "parity-passed", "user-approved"] as const;
export type LabStatus = (typeof statuses)[number];
export type LabTheme = "light" | "dark";

// generated/lab-status.json, written by scripts/lab_status.py (P1-13):
// { "<lab id>": { "light": LabStatus, "dark": LabStatus } }. A missing file, lab id or theme is a draft.
export function readLabStatus(): (labId: string, theme: LabTheme) => LabStatus {
  const file = join(process.cwd(), "src", "generated", "lab-status.json");
  let all: Record<string, Partial<Record<LabTheme, LabStatus>>> = {};
  try {
    all = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw new Error(`${file}: ${(error as Error).message}`);
  }
  return (labId, theme) => {
    const status = all[labId]?.[theme] ?? "draft";
    if (!statuses.includes(status)) throw new Error(`${file}: ${labId} ${theme} has unknown status '${status}'`);
    return status;
  };
}
