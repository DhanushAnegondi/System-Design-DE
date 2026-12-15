"use client";

// The home page's topic list. Hover or focus a built topic to preview it; on a touch screen the first tap
// previews and the second opens. Wide screens show the card beside the list, narrow ones under the row.
import Link from "next/link";
import { type ComponentType, useEffect, useState, useSyncExternalStore } from "react";
import { holdNavigation } from "@/components/page/route-motion";
import type { BuiltTopic, TopicSection } from "./topic-list";

const media = (query: string) => globalThis.window?.matchMedia?.(query).matches ?? false;
const WIDE = "(min-width: 1024px)";

function useWide() {
  return useSyncExternalStore(
    (change) => {
      const list = window.matchMedia?.(WIDE);
      list?.addEventListener("change", change);
      return () => list?.removeEventListener("change", change);
    },
    () => media(WIDE),
    () => false,
  );
}

type Preview = ComponentType<{ slug: string; title: string }>;

// The preview and every topic's preview data are most of the home page's code, so they are fetched when the
// page is idle, or sooner if the reader reaches for the list.
let loaded: Preview | undefined;

function usePreview() {
  const [preview, setPreview] = useState(() => loaded);
  const fetch = () => {
    if (preview) return;
    void import("./preview-card").then((module) => {
      loaded = module.default;
      setPreview(() => module.default);
    });
  };
  useEffect(() => {
    if (window.requestIdleCallback) {
      const id = window.requestIdleCallback(fetch);
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(fetch, 200);
    return () => window.clearTimeout(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once per mount
  return [preview, fetch] as const;
}

function Card({ topic, Preview }: { topic: BuiltTopic; Preview: Preview }) {
  return (
    <div data-tool={topic.tool} className="rounded-md border border-lo bg-ground p-3">
      <Preview slug={topic.slug} title={topic.title} />
    </div>
  );
}

// A very long planned list (Patterns) starts folded, so it does not stretch the page.
function Planned({ section }: { section: TopicSection }) {
  const list = (
    <ul aria-label={`Planned: ${section.title}`} className="mt-3 gap-x-6 text-body text-muted-foreground sm:columns-2">
      {section.planned.map((topic) =>
        // With a summary (the patterns hub): icon, title, the problem and a plain "Planned"; never a link.
        topic.summary ? (
          <li key={topic.slug} className="flex break-inside-avoid items-start gap-3 py-2">
            <span className="mt-0.5">{topic.icon}</span>
            <span className="min-w-0">
              <span className="block text-name">{topic.title}</span>
              <span className="block">{topic.summary}</span>
              <span className="block font-mono text-mono-sm">Planned</span>
            </span>
          </li>
        ) : (
          <li key={topic.slug}>{topic.title}</li>
        ),
      )}
    </ul>
  );
  if (section.planned.length <= 15) return list;
  return (
    <details className="mt-3">
      <summary className="min-h-6 cursor-pointer text-body text-muted-foreground">{section.planned.length} planned topics</summary>
      {list}
    </details>
  );
}

export function TopicListView({ sections }: { sections: TopicSection[] }) {
  const [shown, setShown] = useState<string | null>(null);
  const [preview, fetchPreview] = usePreview();
  const wide = useWide();
  const built = sections.flatMap((s) => s.built);
  const current = built.find((t) => t.slug === shown);

  return (
    <div onPointerOver={fetchPreview} onTouchStart={fetchPreview} onFocus={fetchPreview} className="mt-12 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_28rem]">
      <div className="min-w-0">
        {sections.map((section, i) => {
          const Title = section.group ? "h3" : "h2";
          return (
          <section key={section.id} id={`section-${section.id}`} className="mt-8 first:mt-0">
            {section.group && section.group !== sections[i - 1]?.group && <h2 className="mb-4 text-h2">{section.group}</h2>}
            <Title className={section.group ? "text-name" : "text-h2"}>{section.title}</Title>
            {section.promise && <p className="mt-1 text-body text-muted-foreground">After this section you can {section.promise}.</p>}
            {section.built.length > 0 && (
              <ul aria-label={`Built: ${section.title}`} className="mt-2 flex flex-col gap-1">
                {section.built.map((topic) => (
                  <li key={topic.slug} data-tool={topic.tool}>
                    {/* No prefetch: the static export has no file for the segment next/link asks for. */}
                    <Link
                      href={topic.href}
                      prefetch={false}
                      data-brand={shown === topic.slug ? "on" : undefined}
                      onPointerEnter={(event) => event.pointerType !== "touch" && setShown(topic.slug)}
                      // A tap focuses before it clicks, so on touch only the click previews.
                      onFocus={() => !media("(hover: none)") && setShown(topic.slug)}
                      onClick={(event) => {
                        if (!media("(hover: none)") || shown === topic.slug) return;
                        event.preventDefault();
                        holdNavigation(event.nativeEvent);
                        setShown(topic.slug);
                      }}
                      className="group -mx-3 flex min-h-12 items-start gap-3 rounded-sm px-3 py-2 transition-colors duration-(--d-fast) ease-hl hover:bg-row-hover hover:[&_.text-name]:text-accent focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-focus data-[brand=on]:bg-row-hover"
                    >
                      <span className="mt-0.5 text-muted-foreground">{topic.icon}</span>
                      <span className="min-w-0">
                        <span className="block text-name">{topic.title}</span>
                        <span className="block text-body text-muted-foreground">{topic.summary}</span>
                      </span>
                    </Link>
                    {!wide && preview && current?.slug === topic.slug && (
                      <div className="my-2">
                        <Card topic={topic} Preview={preview} />
                        <Link href={topic.href} prefetch={false} className="mt-1 inline-block py-2 text-body underline underline-offset-4">
                          Open the page
                        </Link>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {section.planned.length > 0 && <Planned section={section} />}
          </section>
          );
        })}
      </div>
      {wide && (
        // Scrolls on its own when the card is taller than the screen; focusable so a keyboard can scroll it.
        <aside aria-label="Topic preview" tabIndex={current ? 0 : undefined} className="sticky top-16 max-h-[calc(100svh-5rem)] overflow-y-auto">
          {current && preview && <Card topic={current} Preview={preview} />}
        </aside>
      )}
    </div>
  );
}
