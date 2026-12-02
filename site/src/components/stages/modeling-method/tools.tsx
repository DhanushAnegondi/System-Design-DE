"use client";

// The page's two tools and their captured data are large, so each is its own chunk, fetched when scrolled near.
import { type ComponentType, lazy, Suspense, useEffect, useRef, useState } from "react";

function WhenReached({ Tool }: { Tool: ComponentType }) {
  const slot = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true));
    watch.observe(slot.current!);
    return () => watch.disconnect();
  }, []);
  const wait = <p className="text-body text-muted-foreground">Loading.</p>;
  return (
    // About the tool's own height, so the text below does not jump when it arrives.
    <div ref={slot} data-lazy-tool className="min-h-[36rem]">
      {near ? <Suspense fallback={wait}><Tool /></Suspense> : wait}
    </div>
  );
}

const SchemaTool = lazy(() => import("./schema-tool"));
const QueryTool = lazy(() => import("./query-tool"));
export const Schema = () => <WhenReached Tool={SchemaTool} />;
export const Queries = () => <WhenReached Tool={QueryTool} />;
