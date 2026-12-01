import type { Metadata } from "next";
import { SiteLink } from "@/components/page/link";
import { labEntries } from "@/lab/index.gen";
import { type LabStatus, readLabStatus } from "@/lab/status";

export const metadata: Metadata = {
  title: "Component lab",
};

const byNumber = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true });

const words: Record<LabStatus, string> = {
  draft: "not passed in review yet",
  "parity-passed": "passed review, waiting for your approval",
  "user-approved": "approved by you",
};

export default function LabIndexPage() {
  const status = readLabStatus();
  const sorted = [...labEntries].sort((a, b) => byNumber(a.cId, b.cId) || byNumber(a.labId, b.labId));

  return (
    <main className="w-full max-w-3xl px-4 py-6 wrap-anywhere sm:px-6">
      <h1 className="text-h1">Component lab</h1>
      {sorted.length === 0 && <p className="mt-4">No lab entries yet.</p>}
      <ul className="mt-8">
        {sorted.map((e) => (
          <li key={e.labId} className="border-t py-4">
            <article aria-labelledby={`lab-${e.labId}`}>
              <h2 id={`lab-${e.labId}`} className="text-name">
                <SiteLink href={e.route} className="inline-flex py-1 underline underline-offset-4">
                  {e.name} <span className="ml-2 font-mono text-mono-md text-muted-foreground">{e.labId}</span>
                </SiteLink>
              </h2>
              <p className="mt-1">Light theme: {words[status(e.labId, "light")]}</p>
              <details className="mt-1 text-mono-md">
                <summary className="w-fit cursor-pointer py-1 text-muted-foreground focus-visible:outline-1 focus-visible:outline-offset-3 focus-visible:outline-focus">
                  Build details
                </summary>
                <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
                  {[
                    ["View", e.view ?? "default"],
                    ["Dark theme", words[status(e.labId, "dark")]],
                    ["Ticket", e.owners.map((o) => o.ticket).join(", ")],
                    ["Fixture", e.fixture],
                    ["Tests", e.tests.map((t) => <div key={t}>{t}</div>)],
                  ].map(([term, detail]) => (
                    <div key={term as string} className="contents">
                      <dt className="text-muted-foreground">{term}</dt>
                      <dd>{detail}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            </article>
          </li>
        ))}
      </ul>
    </main>
  );
}
