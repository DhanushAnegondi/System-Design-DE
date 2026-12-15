import { Button } from "@base-ui/react/button";
import { cva } from "class-variance-authority";
import type { ComponentProps } from "react";

// C20 hairline pill, ported from `.btn` in the Orders Pipeline Simulator prototype; pressed fill from 02 C2.
// Built on the primitive under components/ui/button.tsx, not on that wrapper: its base classes set another
// radius and type size.
// No tailwind-merge here: it reads text-mono-md as a colour and drops it beside text-ink.
export const pillVariants = cva(
  [
    "relative inline-flex h-8 min-w-8 shrink-0 cursor-pointer items-center justify-center gap-2 px-3 whitespace-nowrap select-none",
    "rounded-(--r-pill) border font-mono text-mono-md transition-[color,background-color,border-color,scale] duration-(--d-fast) ease-hl",
    // Press feedback (DS 6.1): a 2% press, scale only, so nothing around it moves.
    "active:not-aria-disabled:scale-[0.98]",
    "focus-visible:outline-1 focus-visible:outline-offset-3 focus-visible:outline-focus",
    // Disabled dims fill, stroke and ink per variant. Element opacity would take the focus ring below 3:1.
    "aria-disabled:cursor-default",
    // 44px touch target on a phone: the drawn pill keeps its 32px height.
    "max-sm:min-w-11 max-sm:after:absolute max-sm:after:inset-x-0 max-sm:after:-inset-y-2",
    "[&_svg]:size-3 [&_svg]:fill-none [&_svg]:stroke-current [&_svg]:[stroke-linecap:round] [&_svg]:[stroke-linejoin:round] [&_svg]:[stroke-width:var(--stroke-icon)]",
  ],
  {
    variants: {
      variant: {
        pill: "border-mid bg-plate text-ink hover:border-ink aria-disabled:border-mid/35 aria-disabled:bg-plate/35 aria-disabled:text-ink/35 aria-disabled:hover:border-mid/35",
        // accent-soft is the ground colour, so the label needs no dimming of its own.
        "pill-pressed": "border-accent bg-accent text-accent-soft aria-disabled:border-accent/35 aria-disabled:bg-accent/35",
      },
    },
  },
);

type PillButtonProps = Omit<ComponentProps<typeof Button>, "className" | "aria-pressed"> & {
  className?: string;
  /** Makes the pill a toggle: sets aria-pressed, and true draws pill-pressed. */
  pressed?: boolean;
};

export function PillButton({ pressed, className, disabled, ...props }: PillButtonProps) {
  const variant = pressed ? "pill-pressed" : "pill";
  return (
    <Button
      data-variant={variant}
      aria-pressed={pressed}
      // A disabled pill keeps its place in the tab order and says aria-disabled; clicks are dropped.
      disabled={disabled}
      focusableWhenDisabled={disabled}
      className={pillVariants({ variant, className })}
      {...props}
    />
  );
}
