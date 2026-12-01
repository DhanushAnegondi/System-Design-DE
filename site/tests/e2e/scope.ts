// GATE_ROUTES, a comma list of slugs, limits a batch gate to its own pages; unset, every route runs.
const only = process.env.GATE_ROUTES?.split(",").filter(Boolean);

/** True when a batch gate runs a subset: whole-site sanity counts (some page dims something) do not apply. */
export const scoped = Boolean(only?.length);
export const inScope = (route: string) => !only?.length || only.some((slug) => route.includes(`/${slug}/`));
