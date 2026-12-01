import { pages } from "@/content/registry";
import { loadCards } from "@/lib/sources/load";

/** A card's number in a page's source list, 1 based; 0 when the page does not list it. */
export const citeNumber = (cards: readonly string[], id: string) => cards.indexOf(id) + 1;

/**
 * `<Cite>` marks where a sentence comes from. It shows nothing (user, 2026-11-26: no citations on screen) but still
 * fails the build for an id with no card, or not in the page's list. `id` may hold several ids with spaces between.
 */
export function citeFor({ cards }: { cards: readonly string[] }) {
  return function Cite({ id }: { id: string }) {
    const known = loadCards();
    for (const one of id.split(" ")) {
      if (!known.some((c) => c.id === one)) throw new Error(`<Cite id="${one}">: no source card`);
      if (!citeNumber(cards, one)) throw new Error(`<Cite id="${one}">: not in this page's cards in content/registry.ts`);
    }
    return null;
  };
}

/** `<Cite id="<tool>--<slug>" />` in page text, checked against the first page that lists the card. */
export function Cite({ id }: { id: string }) {
  const page = pages.find((p) => p.cards.some((c) => c === id.split(" ")[0]));
  return citeFor(page ?? { cards: [] })({ id });
}
