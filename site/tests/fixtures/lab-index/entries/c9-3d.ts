import type { LabEntry } from "@/lab/types";

const files = ["site/src/components/proto/iceberg/iceberg-block/block.tsx"];

export default {
  labId: "C9-3d",
  name: "Iceberg block, 3D",
  cId: "C9",
  view: "3d",
  route: "/kit/c9/3d/",
  owners: [
    { ticket: "P2-08a", agent: "ui", files },
    { ticket: "P2-08b", agent: "md", files },
  ],
  fixture: "site/tests/fixtures/lab/c9-3d.json",
  tests: ["site/tests/unit/projection.test.ts"],
  parity: { states: ["closed"], references: ["iceberg-table-inside-out.png"] },
} satisfies LabEntry;
