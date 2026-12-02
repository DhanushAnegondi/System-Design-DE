import { SiteLink } from "@/components/page/link";
import { pages } from "@/content/registry";
import { pagePath } from "@/lib/register";

/** Previous and next built page in curriculum order, across tracks. */
export function TrackNav({ slug }: { slug: string }) {
  const at = pages.findIndex((page) => page.slug === slug);
  const sides = at < 0 ? [] : ([["Previous", pages[at - 1]], ["Next", pages[at + 1]]] as const).filter(([, page]) => page);
  if (!sides.length) return null;
  return (
    <nav aria-label="Page navigation" className="mt-8 flex flex-wrap justify-between gap-4">
      {sides.map(([side, page]) => (
        <div key={side} className={side === "Next" ? "ml-auto flex flex-col items-end" : "flex flex-col"}>
          <span className="font-mono text-mono-sm text-muted-foreground">{side}</span>
          <SiteLink href={pagePath(page)} className="inline-flex min-h-6 items-center text-name">{page.title}</SiteLink>
        </div>
      ))}
    </nav>
  );
}
