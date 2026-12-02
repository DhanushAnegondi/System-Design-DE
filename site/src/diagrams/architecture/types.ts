// Mirrors schema/architecture.schema.json; change both or neither.

export type ArchitectureEvidence = "captured" | "docs";

export type ArchitectureNode = {
  id: string;
  label: string;
  logo: string | null;
  role: string;
  cards: string[];
  concept: string | null;
  tables: string[];
  stage: number;
  lane: number;
  evidence: ArchitectureEvidence;
};

export type ArchitectureEdge = {
  id: string;
  from: string;
  to: string;
  moves: string;
  /** 1 to 3 words drawn on the edge; says no more than `moves`. */
  label?: string;
  cards: string[];
  evidence: ArchitectureEvidence;
};

export type ArchitectureVariant =
  | { axis: "load"; id: string; label: string; trace: string; active: string[]; dimmed: string[]; hidden: string[] }
  | { axis: "run"; id: string; label: string; phase: string };

export type ArchitectureData = {
  schema: "sdde.architecture/1";
  id: string;
  nodes: ArchitectureNode[];
  edges: ArchitectureEdge[];
  variants: ArchitectureVariant[];
  /** A topic's default stage (components/proto/stage): per walkthrough step id, the ids lit at that step. */
  steps?: Record<string, string[]>;
};
