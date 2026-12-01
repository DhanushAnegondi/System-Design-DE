import type { LabEntry } from "@/lab/types";

const entry: LabEntry = {
  labId: "C9-2d",
  name: "Iceberg block, 2D",
  cId: "C9",
  view: "2d",
  route: "/kit/c9/2d/",
  owners: [
    {
      ticket: "draft-B",
      agent: "ui-builder",
      files: [
        "site/src/components/proto/iceberg/iceberg-block/views/flat.ts",
        "site/src/app/kit/c9/2d/page.tsx",
        "site/src/lab/entries/c9-2d.ts",
      ],
    },
  ],
  fixture: "site/tests/fixtures/lab/c9.json",
  tests: ["site/tests/unit/projection.test.ts", "site/tests/component/iceberg-states.test.tsx", "site/tests/component/iceberg-block.test.tsx"],
  parity: {
    states: ["2d"],
    references: ["results/prototypes/iceberg-table-inside-out_2d.png"],
  },
};

export default entry;
