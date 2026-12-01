import "server-only";
import { join } from "node:path";
import { loadListed } from "../trace/manifest";
import { parseCards, type SourceCard } from "./schema";

/** The card index cards.json of a data folder, sha256-checked against its manifest.json. */
export function loadCards(dir = join(process.cwd(), "src", "generated")): SourceCard[] {
  return loadListed(dir, "cards.json", parseCards);
}
