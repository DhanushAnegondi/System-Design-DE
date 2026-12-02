import type { LabEntry } from "@/lab/types";

const entry: LabEntry = {
  labId: "C15",
  name: "Chips and readouts",
  cId: "C15",
  view: null,
  route: "/kit/c15/",
  owners: [
    {
      ticket: "P2-02b",
      agent: "ui-builder",
      files: [
        "site/src/components/proto/readouts/chip.tsx",
        "site/src/components/proto/readouts/readout-line.tsx",
        "site/tests/component/chip.test.tsx",
        "site/src/app/kit/c15/page.tsx",
        "site/src/lab/entries/c15.ts",
      ],
    },
  ],
  fixture: "site/tests/fixtures/lab/c15.json",
  tests: ["site/tests/component/chip.test.tsx"],
  parity: { states: ["chips"], references: ["results/prototypes/iceberg-table-inside-out.png"] },
};

export default entry;
