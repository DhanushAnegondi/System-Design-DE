import type { LabEntry } from "@/lab/types";

const entry: LabEntry = {
  labId: "C3",
  name: "Step controls",
  cId: "C3",
  view: null,
  route: "/kit/c3/",
  owners: [
    {
      ticket: "P2-01a",
      agent: "ui-builder",
      files: [
        "site/src/components/proto/controls/step-controls.tsx",
        "site/tests/component/step-controls.test.tsx",
        "site/src/app/kit/c3/page.tsx",
        "site/src/lab/entries/c3.ts",
      ],
    },
    {
      ticket: "P2-12b",
      agent: "ui-builder",
      files: [
        "site/src/player/machine.ts",
        "site/src/components/proto/controls/step-controls.tsx",
        "site/tests/unit/machine.test.ts",
        "site/tests/component/step-controls.test.tsx",
        "site/src/app/kit/c3/page.tsx",
        "site/src/lab/entries/c3.ts",
      ],
    },
  ],
  fixture: "site/tests/fixtures/lab/c3.json",
  tests: ["site/tests/component/step-controls.test.tsx"],
  parity: { states: ["playing"], references: ["results/prototypes/orders-pipeline-simulator_t7s.png"] },
};

export default entry;
