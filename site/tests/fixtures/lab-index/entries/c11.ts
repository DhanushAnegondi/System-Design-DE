import type { LabEntry } from "@/lab/types";

export default {
  labId: "C11",
  name: "Inspect card",
  cId: "C11",
  view: null,
  route: "/kit/c11/",
  owners: [{ ticket: "P2-04a", agent: "ui", files: ["site/src/components/proto/cards/inspect-card.tsx"] }],
  fixture: "site/tests/fixtures/lab/c11.json",
  tests: ["site/tests/component/inspect-card.test.tsx"],
  parity: { states: ["closed", "open"], references: ["fixture-c11.png"] },
} satisfies LabEntry;
