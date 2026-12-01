// One lab id (06 Component lab). Each lab ticket default-exports one from entries/<lab-id>.ts.
export type LabEntry = {
  /** As written in the plan: "C11", "C9-3d", "C5-stage". */
  labId: string;
  /** What a person calls it, in sentence case. */
  name: string;
  /** The component it belongs to: "C9" for "C9-3d". */
  cId: string;
  /** null when the lab id is the component's only or composed view. */
  view: string | null;
  route: `/kit/${string}/`;
  /** Every ticket that writes this lab id's files; a later ticket only appends itself. */
  owners: [LabOwner, ...LabOwner[]];
  /** Repo-relative paths. */
  fixture: string;
  tests: string[];
  parity: { states: string[]; references: string[] };
};

export type LabOwner = { ticket: string; agent: string; files: string[] };
