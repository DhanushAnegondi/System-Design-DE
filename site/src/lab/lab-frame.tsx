import type { ReactNode } from "react";
import { SiteLink } from "@/components/page/link";
import type { LabEntry } from "@/lab/types";

/** The shared frame of a lab page: back link, heading, one sentence on what to try, then the specimen. */
export function LabFrame({ entry, hint, children }: { entry: LabEntry; hint: ReactNode; children: ReactNode }) {
  return (
    <main className="flex w-full flex-1 flex-col px-4 py-6 sm:px-6">
      <SiteLink href="/kit/" className="inline-flex py-1 text-mono-md underline underline-offset-4">
        Component lab
      </SiteLink>
      <h1 className="mt-4 text-h2">
        {entry.name} <span className="font-mono text-mono-md text-muted-foreground">{entry.labId}</span>
      </h1>
      <p className="mt-2 max-w-xl">{hint}</p>
      {children}
    </main>
  );
}
