import type { LabEntry } from "@/lab/types";

const entry: LabEntry = {
  labId: "C2",
  name: "Segmented control",
  cId: "C2",
  view: null,
  route: "/kit/c2/",
  owners: [
    {
      ticket: "P2-04b",
      agent: "ui-builder",
      files: [
        "site/src/components/proto/controls/segmented.tsx",
        "site/tests/component/segmented.test.tsx",
        "site/src/app/kit/c2/page.tsx",
        "site/src/lab/entries/c2.ts",
        "site/tests/fixtures/lab/c2.json",
        "site/tests/fixtures/lab/c2.expect.md",
        "site/tests/mutations/segmented.patch",
      ],
    },
    {
      ticket: "P2-12a",
      agent: "ui-builder",
      files: [
        "site/src/components/proto/controls/segmented.tsx",
        "site/tests/component/segmented.test.tsx",
        "site/tests/mutations/segmented.patch",
        "site/src/lab/entries/c2.ts",
      ],
    },
  ],
  fixture: "site/tests/fixtures/lab/c2.json",
  tests: ["site/tests/component/segmented.test.tsx"],
  parity: {
    states: ["view", "pills"],
    references: [
      "results/prototypes/iceberg-table-inside-out.png",
      "results/prototypes/dc-apache-iceberg-glacier-fill_s1.png",
    ],
  },
};

export default entry;
