// One data file per topic in this folder drives the home preview (its process lines) and the
// topic page's production board. Nothing here is captured from a run: nodes cite content/sources cards,
// which are never shown on screen.
import type { ArchIconName } from "@/components/icons/brand-icon";

export type ArchNode = {
  id: string;
  icon: ArchIconName;
  name: string;
  /** Two or three words under the name. */
  role: string;
  /** What it does here, shown on hover, focus and tap. */
  job: string;
  /** [column, row] on the wide drawing; the narrow drawing swaps them. */
  at: readonly [number, number];
  /** An incident page marks the part that fails in the fail tone (tiers board). */
  failing?: boolean;
  cards: readonly string[];
};

export type ArchEdge = {
  from: string;
  to: string;
  /** One short word drawn on the wide board. */
  label?: string;
  /** data: the main path. control: metadata and side paths. schedule: an open ring at the start. */
  kind: "data" | "control" | "schedule";
  /** A bent edge drawn as one S between the facing sides instead of round a corner. */
  sCurve?: boolean;
};

export type ArchStep = { icon: ArchIconName; title: string };

/** One group of a tiers board. With a label it is a dashed, titled box; without one its nodes stand free. */
export type ArchTier = { label?: string; nodes: readonly string[] };

export type TopicArch = {
  slug: string;
  /** The topic's mechanism, in order; the preview lights these beside its model. */
  workflow: readonly ArchStep[];
  nodes: readonly ArchNode[];
  edges: readonly ArchEdge[];
  /** Bent edges that share a side of a node with another edge take their own port on it. */
  spread?: boolean;
  /** A box around adjacent nodes. */
  group?: { label: string; icon: ArchIconName; nodes: readonly string[] };
  /**
   * Opts the board into the tiers drawing (AD-1); `group` and `spread` are then ignored. Every node is in exactly one
   * tier. A phone stacks the tiers in this order, each as one row (at most 3 nodes). On the wide board `at` places
   * the nodes: at most 7 columns, and no node of another tier inside a tier's rectangle.
   */
  tiers?: readonly ArchTier[];
  /** Tiers board: arrows run into the titled groups and end on their nodes, instead of stopping at the border. */
  endsOnNodes?: boolean;
  /** The size of company this stack is chosen for, and what to drop below it (a design judgement). */
  scale?: string;
};
