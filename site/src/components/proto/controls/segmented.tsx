"use client";

import type { KeyboardEvent } from "react";
import { PillButton, pillVariants } from "@/components/proto/controls/pill-button";

// C2 segmented control: one choice out of a few, as a radiogroup. Prototype parts:
// icon  - density control, table-card and `.seg` of Pipeline Components 2D
// text  - `.seg.wideseg` of Pipeline Components 2D
// pills - `.seg` of the glacier-fill prototype
// view  - `.btn.view`, separator and `keep open` of Iceberg Table Inside Out
// No sliding indicator: the prototypes have none.
export type SegmentedProps = {
  /** Names the radiogroup. */
  label: string;
  /** icon is a 14x14 path; the label then becomes the accessible name. */
  options: { value: string; label: string; icon?: string }[];
  /** A value matching no option leaves every radio unchecked. */
  value: string;
  onChange: (value: string) => void;
  variant: "icon" | "text" | "pills" | "view";
  disabled?: boolean;
  /** An on/off button after a separator, outside the radiogroup. */
  toggle?: { label: string; pressed: boolean; onChange: (pressed: boolean) => void };
};

const focus = "focus-visible:outline-1 focus-visible:outline-offset-3 focus-visible:outline-focus";

// Inside one pill border. The ::after gives a 44px touch height on a phone.
const segment = [
  "relative inline-flex h-7 cursor-pointer items-center justify-center rounded-(--r-pill) font-mono text-mono-sm",
  "text-muted-foreground transition-colors duration-(--d-fast) ease-hl",
  "not-aria-disabled:hover:text-ink aria-checked:bg-lo aria-checked:text-ink aria-disabled:cursor-default aria-disabled:text-muted-foreground/35 aria-checked:aria-disabled:bg-lo/35 aria-checked:aria-disabled:text-ink/35",
  "max-sm:after:absolute max-sm:after:inset-x-0 max-sm:after:-inset-y-2",
  focus,
].join(" ");

// Added to the C20 pill. The longer selectors outrank its hover and plate classes; a disabled one does not react.
const pill = {
  pills: [
    "min-w-12 aria-[checked=false]:text-muted-foreground aria-[checked=false]:not-aria-disabled:hover:border-edge aria-[checked=false]:not-aria-disabled:hover:text-ink",
    "aria-checked:border-accent aria-checked:bg-accent aria-checked:text-accent-soft aria-checked:hover:border-accent",
    "aria-[checked=false]:aria-disabled:text-muted-foreground/35",
    "aria-checked:aria-disabled:border-accent/35 aria-checked:aria-disabled:bg-accent/35 aria-checked:aria-disabled:text-accent-soft aria-checked:aria-disabled:hover:border-accent/35",
  ].join(" "),
  view: [
    "aria-[checked=false]:not-aria-disabled:hover:border-edge",
    "aria-checked:border-accent aria-checked:bg-accent-tint aria-checked:text-accent aria-checked:hover:border-accent",
    "aria-checked:aria-disabled:border-accent/35 aria-checked:aria-disabled:bg-accent-tint/35 aria-checked:aria-disabled:text-accent/35",
    "aria-checked:aria-disabled:hover:border-accent/35",
  ].join(" "),
};

const toggleClass = pillVariants({
  variant: "pill",
  className: [
    "aria-[pressed=false]:not-aria-disabled:hover:border-edge",
    "aria-pressed:border-accent aria-pressed:text-accent aria-pressed:hover:border-accent",
    "aria-pressed:aria-disabled:border-accent/35 aria-pressed:aria-disabled:text-accent/35 aria-pressed:aria-disabled:hover:border-accent/35",
  ].join(" "),
});

const steps: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

export function Segmented({ label, options, value, onChange, variant, disabled, toggle }: SegmentedProps) {
  const joined = variant === "icon" || variant === "text";
  const tabStop = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const radios = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')];
    const from = radios.indexOf(event.target as HTMLElement);
    const step = steps[event.key];
    let to: number;
    if (event.key === "Home") to = 0;
    else if (event.key === "End") to = radios.length - 1;
    else if (step) to = (from + step + radios.length) % radios.length;
    else return;
    if (from < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    if (disabled) return;
    radios[to].focus();
    onChange(options[to].value);
  }

  const group = (
    <div
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      onKeyDown={onKeyDown}
      className={joined ? "inline-flex gap-1 rounded-(--r-pill) border border-mid p-1" : "flex flex-wrap gap-2"}
    >
      {options.map((option, i) => {
        const props = {
          type: "button" as const,
          role: "radio",
          "aria-checked": option.value === value,
          "aria-label": option.icon ? option.label : undefined,
          tabIndex: i === tabStop ? 0 : -1,
          onClick: () => {
            if (!disabled) onChange(option.value);
          },
        };
        const content = option.icon ? (
          <svg
            viewBox="0 0 14 14"
            aria-hidden="true"
            className="size-3.5 fill-none stroke-current [stroke-linecap:round] [stroke-width:var(--stroke-icon)]"
          >
            <path d={option.icon} />
          </svg>
        ) : (
          option.label
        );
        return joined ? (
          <button
            key={option.value}
            {...props}
            aria-disabled={disabled || undefined}
            className={`${segment} ${variant === "icon" ? "w-8 max-sm:w-11" : "px-3"}`}
          >
            {content}
          </button>
        ) : (
          <PillButton key={option.value} {...props} disabled={disabled} className={pill[variant]}>
            {content}
          </PillButton>
        );
      })}
    </div>
  );

  if (!toggle) return group;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {group}
      <span aria-hidden="true" className="my-1 w-px self-stretch bg-lo" />
      <button
        type="button"
        aria-pressed={toggle.pressed}
        aria-disabled={disabled || undefined}
        onClick={() => {
          if (!disabled) toggle.onChange(!toggle.pressed);
        }}
        className={toggleClass}
      >
        {toggle.label}
      </button>
    </div>
  );
}
