import type { LabEntry } from "@/lab/types";

const entry: LabEntry = {
  labId: "N1",
  name: "Breadcrumb",
  cId: "N1",
  view: null,
  route: "/kit/crumbs/",
  owners: [
    {
      ticket: "N1",
      agent: "ui-builder",
      files: [
        "site/src/components/ui/breadcrumb.tsx",
        "site/src/components/page/crumbs.tsx",
        "site/src/components/page/topic-page.tsx",
        "site/tests/component/crumbs.test.tsx",
        "site/tests/component/topic-page.test.tsx",
        "site/src/app/kit/crumbs/page.tsx",
        "site/src/lab/entries/crumbs.ts",
      ],
    },
  ],
  // The track of each page and its short label come from the curriculum, not hand written.
  fixture: "site/src/generated/curriculum.json",
  tests: ["site/tests/component/crumbs.test.tsx", "site/tests/component/topic-page.test.tsx"],
  parity: { states: ["rest"], references: ["results/open-fixes/crumbs/shots/kit-crumbs-1440.png"] },
};

export default entry;
