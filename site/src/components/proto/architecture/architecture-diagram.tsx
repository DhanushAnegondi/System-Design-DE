// N4 on a page (02 N4): reads the data file, the traces' views and the source cards, then hands them to the
// interactive client part. Must sit inside the page's <VariantScope>.
import { loadViews } from "@/components/page/concept-data";
import type { ArchitectureData } from "@/diagrams/architecture/types";
import { loadCards } from "@/lib/sources/load";
import { GENERATED, loadTraces } from "@/lib/trace/load";
import { loadListed } from "@/lib/trace/manifest";
import { ArchitectureInteractive } from "./architecture-interactive";
import { commitSteps } from "./inspect";

export function ArchitectureDiagram({ id }: { id: string }) {
  // Schema-checked by make site-data; here only the sha256 is checked.
  const data = loadListed(GENERATED, `architecture/${id}.json`, (json) => json as ArchitectureData);
  const traces = loadTraces();
  const trace = (name: string) => {
    const found = traces.find((t) => t.id === name);
    if (!found) throw new Error(`architecture ${id}: no trace ${name}`);
    return found;
  };
  // What is passed on is sent to the browser: the cards read sample rows and SQL, nothing else.
  const views = Object.fromEntries(
    data.variants
      .flatMap((v) => (v.axis === "load" ? Object.entries(loadViews(trace(v.trace))) : []))
      .filter(([path]) => path.startsWith("rows/") || path.endsWith(".sql")),
  );

  // No source is shown, but a missing card still fails the build.
  const known = new Set(loadCards().map((card) => card.id));
  for (const { cards } of [...data.nodes, ...data.edges]) {
    if (!known.has(cards[0])) throw new Error(`architecture ${id}: no source card ${cards[0]}`);
  }

  return (
    <ArchitectureInteractive
      data={data}
      views={views}
      concept={commitSteps(trace("concept-commit-overwrite"))}
    />
  );
}
