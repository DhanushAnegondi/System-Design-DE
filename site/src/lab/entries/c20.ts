import type { LabEntry } from "@/lab/types";

const entry: LabEntry = {
  labId: "C20",
  name: "Pill buttons",
  cId: "C20",
  view: null,
  route: "/kit/c20/",
  owners: [
    {
      ticket: "P2-04c",
      agent: "ui-builder",
      files: [
        "site/src/components/proto/controls/pill-button.tsx",
        "site/tests/component/pill-button.test.tsx",
        "site/src/app/kit/c20/page.tsx",
        "site/src/app/kit/layout.tsx",
        "site/src/lab/theme-pill.tsx",
        "site/src/lab/entries/c20.ts",
      ],
    },
    {
      ticket: "P2-12a",
      agent: "ui-builder",
      files: [
        "site/src/components/proto/controls/pill-button.tsx",
        "site/tests/component/pill-button.test.tsx",
        "site/tests/mutations/pill-button.patch",
        "site/src/lab/entries/c20.ts",
      ],
    },
  ],
  fixture: "site/tests/fixtures/lab/c20.json",
  tests: ["site/tests/component/pill-button.test.tsx"],
  parity: { states: ["default"], references: ["results/prototypes/orders-pipeline-simulator_t7s.png"] },
};

export default entry;
