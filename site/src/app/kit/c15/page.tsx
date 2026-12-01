// Lab route for C15: chips, summary line and caption pair over the fold of a cut of the real concept-commit capture.
import { Chip, tableReadout } from "@/components/proto/readouts/chip";
import { ReadoutLine } from "@/components/proto/readouts/readout-line";
import { scan } from "@/player/reduce";
import type { Trace } from "@/player/types";
import entry from "@/lab/entries/c15";
import { LabFrame } from "@/lab/lab-frame";
import fixture from "../../../../tests/fixtures/lab/c15.json";

const table = "db.orders";
const now = tableReadout(scan(fixture as unknown as Trace).at(-1)!.state, table);

export default function C15Page() {
  const chips = [
    ["metadata", now.metadata],
    ["snapshot", now.snapshot],
    ["data files", now.dataFiles],
    ["records", now.records],
  ] as const;

  return (
    <LabFrame entry={entry} hint="These readouts hold fixed values, so there is nothing to click.">
      <div data-parity-state="chips" className="mt-8 flex max-w-xs flex-col gap-6">
        <p className="font-mono text-mono-sm text-muted-foreground">{table} after load_0001</p>
        <ul aria-label={table} className="flex flex-wrap gap-2">
          {chips.map(
            ([label, value]) =>
              value !== null && (
                <li key={label}>
                  <Chip label={label} value={value} />
                </li>
              ),
          )}
        </ul>
        <ReadoutLine
          parts={[
            ...(now.snapshot ? [{ label: "snapshot", value: now.snapshot }] : []),
            { value: now.dataFiles, unit: "data file" },
            { value: now.records, unit: "record" },
          ]}
        />
        <ReadoutLine name={table} parts={now.metadata ? [{ label: "metadata", value: now.metadata }] : []} />
      </div>
    </LabFrame>
  );
}
