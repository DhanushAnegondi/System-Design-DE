import { TableCard } from "@/components/proto/tables/table-card";
import { GENERATED } from "@/lib/trace/load";
import { loadListed } from "@/lib/trace/manifest";

// Server component. Every number and word is from data/<topic>/assumptions.yaml via estimate.py and site_data.py.
type Data = {
  terms?: Record<string, string>;
  estimates: {
    id: string;
    value: number;
    unit: string;
    formula: string;
    inputs: Record<string, number>;
    label?: string;
    decides?: { headline: string; text: string };
  }[];
};

const format = (n: number) => n.toLocaleString("en-US");
const SIZES = [[1e12, "TB"], [1e9, "GB"], [1e6, "MB"], [1e3, "KB"]] as const;
const bytes = (n: number) => {
  const [size, name] = SIZES.find(([size]) => n >= size) ?? [1, "B"];
  return `${format(n / size)} ${name}`;
};
const inBytes = (unit: string) => unit === "bytes" || unit.startsWith("bytes/");
const OPERATOR: Record<string, string> = { "**": "^", "*": "×", "/": "÷" };

// `section={false}` for a second table on the same page: a page has one size section.
export function Estimate({ topic, section = true }: { topic: string; section?: boolean }) {
  const { estimates, terms = {} } = loadListed(GENERATED, `estimate/${topic}.json`, (d) => d as Data);
  // A formula that is only one name (bytes per row) is an assumption, not a result: no row.
  // A result with no label, or an input with no words, fails the build.
  const rows = estimates
    .filter((e) => !/^\w+$/.test(e.formula))
    .map(({ id, value, unit, formula, inputs, label }) => {
      const calculation = formula
        .replace(/\*\*|[*/]/g, (op) => OPERATOR[op])
        // A name followed by "(" is min, max or ceil.
        .replace(/\b[a-z_]\w*\b(?!\()/gi, (name) => {
          const n = inputs[name];
          if (!terms[name] || n === undefined) throw new Error(`<Estimate>: no words or value for ${name}`);
          return `${name.includes("bytes") ? bytes(n) : format(n)} ${terms[name]}`;
        });
      if (!label) throw new Error(`<Estimate>: no label for ${id}`);
      const result = inBytes(unit) ? `${bytes(value)}${unit.slice("bytes".length)}` : `${format(value)} ${unit}`;
      return { quantity: label, calculation, result };
    });
  const decisions = estimates.flatMap(({ id, value, unit, decides }) =>
    decides ? [{ id, ...decides, amount: inBytes(unit) ? bytes(value) : format(value) }] : [],
  );

  return (
    <div data-section={section ? "size" : undefined} className="min-w-0">
      {/* The first column wraps too, or a long quantity pushes the result out of the card. */}
      <div className="mt-4 sm:[&_td:first-child]:whitespace-normal!">
        <TableCard
          caption="Size estimate: quantity, calculation and result"
          // A "number" cell does not wrap, so a result keeps its unit and the calculation takes the wrapping.
          columns={["quantity", "calculation", "result"].map((key) => ({ key, label: key, kind: key === "result" ? "number" : "text", align: "left" }))}
          rows={rows}
          sortable={false}
          density="fixed"
          wrap
          stack
        />
      </div>
      {decisions.length > 0 && (
        <>
          <p className="mt-6">What the numbers decide:</p>
          <ul className="mt-2 flex list-disc flex-col gap-2 pl-6">
            {decisions.map(({ id, amount, headline, text }) => (
              <li key={id}>
                <strong>
                  {amount} {headline}
                </strong>
                : {text}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
