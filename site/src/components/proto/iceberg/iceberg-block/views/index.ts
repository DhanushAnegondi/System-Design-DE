import { eye } from "./eye";
import { flat } from "./flat";
import { iso } from "./iso";

export const VIEWS = { "3d": iso, eye, "2d": flat } as const;
export type ViewId = keyof typeof VIEWS;
