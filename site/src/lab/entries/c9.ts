import type { LabEntry } from "@/lab/types";

const entry: LabEntry = {
  labId: "C9",
  name: "Iceberg block",
  cId: "C9",
  view: null,
  route: "/kit/c9/",
  owners: [
    {
      ticket: "draft-B",
      agent: "ui-builder",
      files: [
        "site/src/components/proto/iceberg/iceberg-block/views/iso.ts",
        "site/src/components/proto/iceberg/iceberg-block/views/eye.ts",
        "site/src/components/proto/iceberg/iceberg-block/views/flat.ts",
        "site/src/app/kit/c9/page.tsx",
        "site/src/app/kit/c9/specimen.tsx",
        "site/src/lab/entries/c9.ts",
        "site/src/components/proto/iceberg/iceberg-block/index.tsx",
        "site/src/components/proto/iceberg/iceberg-block/stage.tsx",
        "site/src/components/proto/iceberg/iceberg-block/scene.tsx",
        "site/src/components/proto/iceberg/iceberg-block/panel.tsx",
        "site/src/components/proto/iceberg/iceberg-block/model.ts",
        "site/src/components/proto/iceberg/iceberg-block/cards.ts",
        "site/src/components/proto/iceberg/iceberg-block/motion.ts",
        "site/src/components/proto/iceberg/iceberg-block/projection.ts",
        "site/src/components/proto/iceberg/iceberg-block/views/index.ts",
        "site/tests/unit/projection.test.ts",
        "site/tests/component/iceberg-states.test.tsx",
        "site/tests/component/iceberg-block.test.tsx",
        "site/tests/fixtures/lab/c9.gen.py",
        "site/tests/fixtures/lab/c9.json",
        "site/tests/fixtures/lab/c9.expect.md",
      ],
    },
  ],
  fixture: "site/tests/fixtures/lab/c9.json",
  tests: ["site/tests/unit/projection.test.ts", "site/tests/component/iceberg-states.test.tsx", "site/tests/component/iceberg-block.test.tsx"],
  parity: {
    states: ["3d", "eye", "2d", "card", "step"],
    references: ["results/prototypes/iceberg-table-inside-out_hover-open.png", "results/prototypes/iceberg-table-inside-out_2d.png"],
  },
};

export default entry;
