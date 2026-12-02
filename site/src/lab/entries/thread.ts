import type { LabEntry } from "@/lab/types";

const entry: LabEntry = {
  labId: "K2",
  name: "Thread connector",
  cId: "K2",
  view: null,
  route: "/kit/thread/",
  owners: [
    {
      ticket: "K1-K2",
      agent: "ui-builder",
      files: [
        "site/src/components/proto/thread/geometry.ts",
        "site/src/components/proto/thread/clock.ts",
        "site/src/components/proto/thread/thread.tsx",
        "site/tests/unit/thread-geometry.test.ts",
        "site/tests/component/thread.test.tsx",
        "site/src/app/kit/thread/page.tsx",
        "site/src/lab/entries/thread.ts",
      ],
    },
  ],
  // Generated from the committed Kafka capture, not hand written.
  fixture: "site/src/generated/kafka/kafka-partitions-offsets-groups.json",
  tests: ["site/tests/unit/thread-geometry.test.ts", "site/tests/component/thread.test.tsx"],
  parity: { states: ["rest"], references: ["results/sprint-2/kit/kafka-interactive-before.png"] },
};

export default entry;
