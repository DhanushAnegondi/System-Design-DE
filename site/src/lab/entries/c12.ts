import type { LabEntry } from "@/lab/types";

const entry: LabEntry = {
  labId: "C12",
  name: "Code block",
  cId: "C12",
  view: null,
  route: "/kit/c12/",
  owners: [
    {
      ticket: "P2-03c",
      agent: "ui-builder",
      files: [
        "site/src/components/proto/cards/code-block.tsx",
        "site/tests/component/code-block.test.tsx",
        "site/src/app/kit/c12/page.tsx",
        "site/src/lab/entries/c12.ts",
        "site/tests/fixtures/lab/c12.json",
        "site/tests/fixtures/lab/c12.expect.md",
        "site/tests/mutations/code-block.patch",
      ],
    },
  ],
  fixture: "site/tests/fixtures/lab/c12.json",
  tests: ["site/tests/component/code-block.test.tsx"],
  parity: {
    states: ["json", "sql"],
    references: [
      "results/prototypes/dc-e-line-sketchbook.png",
      "results/prototypes/iceberg-table-inside-out_hover-open.png",
    ],
  },
};

export default entry;
