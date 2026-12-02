import type { LabEntry } from "@/lab/types";

const entry: LabEntry = {
  labId: "C9-eye",
  name: "Iceberg block, eye level",
  cId: "C9",
  view: "eye",
  route: "/kit/c9/eye/",
  owners: [
    {
      ticket: "draft-B",
      agent: "ui-builder",
      files: [
        "site/src/components/proto/iceberg/iceberg-block/views/eye.ts",
        "site/src/app/kit/c9/eye/page.tsx",
        "site/src/lab/entries/c9-eye.ts",
      ],
    },
  ],
  fixture: "site/tests/fixtures/lab/c9.json",
  tests: ["site/tests/unit/projection.test.ts", "site/tests/component/iceberg-states.test.tsx", "site/tests/component/iceberg-block.test.tsx"],
  parity: {
    states: ["eye"],
    references: ["results/prototypes/iceberg-table-inside-out_hover-open.png"],
  },
};

export default entry;
