import type { LabEntry } from "@/lab/types";

const entry: LabEntry = {
  labId: "C9-3d",
  name: "Iceberg block, 3D",
  cId: "C9",
  view: "3d",
  route: "/kit/c9/3d/",
  owners: [
    {
      ticket: "draft-B",
      agent: "ui-builder",
      files: [
        "site/src/components/proto/iceberg/iceberg-block/views/iso.ts",
        "site/src/app/kit/c9/3d/page.tsx",
        "site/src/lab/entries/c9-3d.ts",
      ],
    },
  ],
  fixture: "site/tests/fixtures/lab/c9.json",
  tests: ["site/tests/unit/projection.test.ts", "site/tests/component/iceberg-states.test.tsx", "site/tests/component/iceberg-block.test.tsx"],
  parity: {
    states: ["3d"],
    references: ["results/prototypes/iceberg-table-inside-out_hover-open.png"],
  },
};

export default entry;
