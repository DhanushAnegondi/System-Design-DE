import type { LabEntry } from "@/lab/types";

const entry: LabEntry = {
  labId: "C11",
  name: "Inspect card",
  cId: "C11",
  view: null,
  route: "/kit/c11/",
  owners: [
    {
      ticket: "P2-04a",
      agent: "ui-builder",
      files: [
        "site/src/components/proto/cards/inspect-card.tsx",
        "site/tests/component/inspect-card.test.tsx",
        "site/src/app/kit/c11/page.tsx",
        "site/src/lab/entries/c11.ts",
        "site/tests/fixtures/lab/c11.json",
        "site/tests/fixtures/lab/c11.expect.md",
        "site/tests/mutations/inspect-card.patch",
      ],
    },
    {
      ticket: "C11-change1",
      agent: "ui-builder",
      files: [
        "site/src/components/proto/cards/inspect-card.tsx",
        "site/tests/component/inspect-card.test.tsx",
        "site/src/lab/entries/c11.ts",
      ],
    },
    {
      ticket: "P2-12c",
      agent: "ui-builder",
      files: [
        "site/src/components/proto/cards/inspect-card.tsx",
        "site/src/app/kit/c11/page.tsx",
        "site/tests/component/inspect-card.test.tsx",
        "site/tests/component/code-block.test.tsx",
        "site/tests/mutations/inspect-card.patch",
        "site/src/lab/entries/c11.ts",
      ],
    },
  ],
  fixture: "site/tests/fixtures/lab/c11.json",
  tests: ["site/tests/component/inspect-card.test.tsx"],
  parity: {
    states: ["iceberg", "postgres"],
    references: [
      "results/prototypes/iceberg-table-inside-out_hover-open.png",
      "results/prototypes/orders-pipeline-simulator_hover-pg.png",
    ],
  },
};

export default entry;
