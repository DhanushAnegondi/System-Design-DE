import type { LabEntry } from "@/lab/types";

const entry: LabEntry = {
  labId: "C16",
  name: "Phase list",
  cId: "C16",
  view: null,
  route: "/kit/c16/",
  owners: [
    {
      ticket: "P2-01b",
      agent: "ui-builder",
      files: [
        "site/src/components/proto/readouts/phase-list.tsx",
        "site/tests/component/phase-list.test.tsx",
        "site/src/app/kit/c16/page.tsx",
        "site/src/lab/entries/c16.ts",
      ],
    },
    {
      ticket: "P2-12a",
      agent: "ui-builder",
      files: [
        "site/src/components/proto/readouts/phase-list.tsx",
        "site/tests/component/phase-list.test.tsx",
        "site/tests/mutations/phase-list.patch",
        "site/src/lab/entries/c16.ts",
      ],
    },
  ],
  fixture: "site/tests/fixtures/lab/c16.json",
  tests: ["site/tests/component/phase-list.test.tsx"],
  parity: { states: ["load"], references: ["results/prototypes/orders-pipeline-simulator_t7s.png"] },
};

export default entry;
