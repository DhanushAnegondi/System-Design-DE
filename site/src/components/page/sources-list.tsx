import { loadCards } from "@/lib/sources/load";
import { DEEP_DIVE } from "./sources-deep-dive";
import { SiteLink } from "./link";

/**
 * The collapsed "Deep dive" panel, at the right of the page's end. In the page flow, not fixed, so it covers nothing.
 * A page with no chosen links, or a link with no card, fails the build.
 */
export function DeepDive({ slug }: { slug: string }) {
  const picks = DEEP_DIVE[slug];
  if (!picks) throw new Error(`<DeepDive>: no links chosen for ${slug} in sources-deep-dive.ts`);
  const cards = new Map(loadCards().map((c) => [c.id, c]));

  return (
    <details className="mt-12 ml-auto w-fit max-w-full rounded-md bg-plate px-4 py-1">
      <summary className="cursor-pointer py-2 text-muted-foreground hover:text-ink focus-visible:outline-1 focus-visible:outline-offset-3 focus-visible:outline-focus">
        Deep dive
      </summary>
      <ul className="m-0! flex list-none! flex-col gap-1 pb-3 pl-0!">
        {picks.map(([id, title]) => {
          const card = cards.get(id);
          if (!card) throw new Error(`<DeepDive>: no source card for ${id}`);
          return (
            <li key={id}>
              <SiteLink href={card.url} className="inline-flex py-1 underline decoration-lo underline-offset-4">
                {title}
              </SiteLink>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
