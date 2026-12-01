import type { LabEntry } from "@/lab/types";

const entry: LabEntry = {
  labId: "C1",
  name: "Table card",
  cId: "C1",
  view: null,
  route: "/kit/c1/",
  owners: [
    {
      ticket: "P2-03a",
      agent: "ui-builder",
      files: [
        "site/src/components/proto/tables/table-card.tsx",
        "site/tests/component/table-card.test.tsx",
        "site/src/app/kit/c1/page.tsx",
        "site/src/lab/entries/c1.ts",
        "site/tests/fixtures/lab/c1.json",
        "site/tests/fixtures/lab/c1.expect.md",
        "site/tests/mutations/table-card.patch",
      ],
    },
    {
      ticket: "P2-12a",
      agent: "ui-builder",
      files: [
        "site/src/components/proto/tables/table-card.tsx",
        "site/tests/component/table-card.test.tsx",
        "site/tests/mutations/table-card.patch",
        "site/src/lab/entries/c1.ts",
      ],
    },
  ],
  fixture: "site/tests/fixtures/lab/c1.json",
  tests: ["site/tests/component/table-card.test.tsx"],
  parity: {
    states: ["default", "sorted", "condensed"],
    references: [
      "results/prototypes/dc-table-card_default.png",
      "results/prototypes/dc-e-line-sketchbook.png",
      "results/prototypes/dc-table-card_sorted.png",
      "results/prototypes/dc-table-card_density-Condensed rows.png",
    ],
  },
};

export default entry;
