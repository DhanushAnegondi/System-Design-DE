// URL state (03 section 3.6): `#<playerId>=<step index>`, beside other key=value pairs.
import { clampStep } from "./reduce";
import type { StepIndex } from "./types";

const parts = (hash: string) => hash.replace(/^#/, "").split("&");

export const readParam = (hash: string, key: string) =>
  parts(hash).find((part) => part.startsWith(`${key}=`))?.slice(key.length + 1);

/** The step the hash asks of this player, clamped; null when absent or malformed. */
export function parseHash(hash: string, playerId: string, total: number): StepIndex | null {
  const value = readParam(hash, playerId);
  return value && /^\d+$/.test(value) ? clampStep(Number(value), total) : null;
}

/** The hash with one pair set, or removed at null. A plain anchor survives only a removal of an absent pair. */
export function writeParam(hash: string, key: string, value: string | null): string {
  const mine = (part: string) => part.startsWith(`${key}=`);
  if (value === null && !parts(hash).some(mine)) return hash;
  const kept = parts(hash).filter((part) => part.includes("=") && !mine(part));
  if (value !== null) kept.push(`${key}=${value}`);
  return kept.length ? `#${kept.join("&")}` : "";
}

/** The hash with this player's step set, or removed at -1. */
export const writeHash = (hash: string, playerId: string, index: number) =>
  writeParam(hash, playerId, index < 0 ? null : String(index));
