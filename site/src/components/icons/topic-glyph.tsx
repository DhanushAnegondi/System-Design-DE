"use client";

// A topic's icon as the browser draws it: the drawing itself lives once in topic-sprite.svg, so neither the
// HTML nor the menu's JavaScript carries a hundred glyphs. A client component, so a server list sends its two props
// rather than the drawn element; keep the icon libraries out of here.
import type { CSSProperties } from "react";
import sprite from "./topic-sprite.svg";

/** A sprite id (a line glyph), a single-colour product mark in the sprite, or a product mark's own file. */
export type IconRef = string | { brand: string; viewBox: string; colour: string } | { brand: string; src: string };

const file = sprite as string | { src: string };
const SPRITE = typeof file === "string" ? file : file.src;

export function TopicGlyph({ icon, size = 16 }: { icon: IconRef; size?: number }) {
  if (typeof icon === "string") {
    return (
      <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="brand-icon brand-icon-glyph shrink-0">
        <use href={`${SPRITE}#${icon}`} />
      </svg>
    );
  }
  const shared = { "aria-hidden": true, "data-icon": icon.brand, width: size, height: size } as const;
  if ("src" in icon) {
    // The height is a style too: a stylesheet reset (img height: auto) beats the attribute.
    // eslint-disable-next-line @next/next/no-img-element -- a fixed local mark; next/image adds nothing
    return <img {...shared} alt="" src={icon.src} style={{ height: size }} className="brand-icon shrink-0 object-contain" />;
  }
  return (
    <svg {...shared} viewBox={icon.viewBox} fill="currentColor" className="brand-icon shrink-0" style={{ "--brand": icon.colour } as CSSProperties}>
      <use href={`${SPRITE}#${icon.brand}`} />
    </svg>
  );
}
