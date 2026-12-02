import type { MDXComponents } from "mdx/types";
import { Cite } from "@/components/page/cite";
import { Estimate } from "@/components/page/estimate";
import { Reveal } from "@/components/page/reveal";
import { TableCheck } from "@/components/page/table-check";
import { TrackNav } from "@/components/page/track-nav";

// Required by @next/mdx. The other tags of docs/plan/03 section 2.2 are added by P3-04.
// Markdown pipe tables, drawn like the table card; cells wrap, so a phone needs no sideways scroll.
const components: MDXComponents = {
  Cite,
  Estimate,
  Reveal,
  TableCheck,
  TrackNav,
  table: (props) => (
    <div className="mt-4 overflow-x-auto rounded-(--r-lg) border border-lo">
      <table {...props} className="w-full border-collapse text-left text-mono-md" />
    </div>
  ),
  th: (props) => <th {...props} scope="col" className="px-3 py-2 align-top font-normal text-muted-foreground" />,
  td: (props) => <td {...props} className="border-t border-divider px-3 py-2 align-top" />,
};

export function useMDXComponents(): MDXComponents {
  return components;
}
