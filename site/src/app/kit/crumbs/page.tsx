import type { Metadata } from "next";
import { TopicCrumbs } from "@/components/page/crumbs";
import { pages } from "@/content/registry";
import entry from "@/lab/entries/crumbs";
import { LabFrame } from "@/lab/lab-frame";

export const metadata: Metadata = {
  title: "Breadcrumb N1",
};

const first = (kind: "concept" | "question") => pages.find((p) => p.kind === kind)!;
const longest = pages.reduce((a, b) => (b.title.length > a.title.length ? b : a));

export default function CrumbsPage() {
  const rows = [
    ["A concept", first("concept")],
    ["A question", first("question")],
    ["The longest title", longest],
  ] as const;
  return (
    <LabFrame entry={entry} hint="The crumb that opens a topic page. Narrow the window to 390 px: it stays on one line and the title is cut with an ellipsis.">
      <div className="mt-8 flex max-w-2xl flex-col gap-6">
        {rows.map(([label, page]) => (
          <section key={page.slug}>
            <h2 className="font-mono text-mono-sm text-muted-foreground">{label}</h2>
            <TopicCrumbs slug={page.slug} title={page.title} />
          </section>
        ))}
      </div>
    </LabFrame>
  );
}
