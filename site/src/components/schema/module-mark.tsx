// A module's identity: its icon and colour token. Colour is never the only signal: the icon and the name go with it.
import { Boxes, CreditCard, RadioTower, Wrench } from "lucide-react";
import type { CSSProperties } from "react";

const ICONS: Record<string, typeof Boxes> = { billing: CreditCard, maintenance: Wrench, docks: RadioTower };

/** Sets --mbc for a module's element; core elements get nothing and keep the accent. */
export const modStyle = (id?: string) => (id ? ({ "--mbc": `var(--mod-${id})` } as CSSProperties) : undefined);

export function ModIcon({ id, label }: { id: string; label?: string }) {
  const Icon = ICONS[id] ?? Boxes;
  return <Icon className="mod-icon" size={14} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })} />;
}
