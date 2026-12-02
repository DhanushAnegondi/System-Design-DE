// C15 summary line (`snapshot s3 · 3 data files · 24 records`) and caption pair (name, then state), from the prototypes.
import { Fragment } from "react";
import { Value } from "./chip";

export type ReadoutPart = { label?: string; value: string | number; unit?: string };

export function ReadoutLine({ name, parts }: { name?: string; parts: ReadoutPart[] }) {
  return (
    <p className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
      {name && <em className="text-name text-ink not-italic">{name}</em>}{" "}
      <span className="font-mono text-mono-sm text-muted-foreground">
        {parts.map(({ label, value, unit }, i) => (
          <Fragment key={label ?? unit}>
            {i > 0 && " · "}
            {label && `${label} `}
            <Value value={value} />
            {unit && ` ${unit}${value === 1 ? "" : "s"}`}
          </Fragment>
        ))}
      </span>
    </p>
  );
}
