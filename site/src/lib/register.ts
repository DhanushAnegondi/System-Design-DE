// Route to data-register. data-tool needs no map: it is the registry entry's `tool` value.
import { pages, type PageEntry, type Register } from "@/content/registry";

// Walkthrough and troubleshooting pages live with the questions.
export const routeOf = (kind: PageEntry["kind"]) => (kind === "concept" ? "concepts" : "questions");
export const pagePath = (page: PageEntry) => `/${routeOf(page.kind)}/${page.slug}/`;

export const registerByRoute: Record<string, Register> = {
  "/": "explainer",
  ...Object.fromEntries(pages.map((page) => [pagePath(page), page.register])),
};
