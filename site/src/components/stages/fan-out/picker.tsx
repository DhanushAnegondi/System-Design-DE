"use client";

// The rerun rule on a three-zone night, in three small groups. Answers and ride totals come from the simulation.
import { useState } from "react";
import { Rows } from "@/components/page/data-blocks";
import { Segmented } from "@/components/proto/controls/segmented";
import { Simulated } from "@/components/proto/readouts/simulated";
import { capture } from "./scenes";

const GROUPS = {
  night: {
    label: "First night",
    caption: "The first night and a correction",
    cases: {
      first_run: "z1, z2 and z3 run",
      z1_again: "z1 runs again",
      z2_v2: "z2 version 2: 4 rides",
      z2_v1_after: "z2 version 1 turns up late",
      z2_v2_other_content: "z2 version 2, now 6 rides",
    },
  },
  odd: {
    label: "Odd arrivals",
    caption: "Strangers and slow attempts",
    cases: {
      z9_not_in_manifest: "z9, not on the list",
      z1_older_attempt: "an old z1 attempt writes",
      join_retry: "the join runs again",
    },
  },
  fixed: {
    label: "The bad file, fixed",
    caption: "z3 after a fix",
    cases: {
      z3_same_version_now_readable: "z3 as version 1, now readable",
      z3_replayed_v2: "z3 as version 2: 2 rides",
      join_older_attempt: "the first join writes late",
    },
  },
} as const;

const SAID: Record<string, string> = { applied: "applied", duplicate: "duplicate", stale: "stale, refused", conflict: "conflict, held", refused: "refused" };

export function Cases() {
  const [value, setValue] = useState<keyof typeof GROUPS>("night");
  const group = GROUPS[value];
  return (
    <div className="mt-4 min-w-0">
      <Segmented label="Cases to try" variant="pills" value={value} onChange={(v) => setValue(v as keyof typeof GROUPS)} options={Object.entries(GROUPS).map(([key, g]) => ({ value: key, label: g.label }))} />
      <Rows
        key={value}
        caption={group.caption}
        rows={Object.entries(group.cases).map(([name, said]) => {
          const found = capture.cases.find((c) => c.case === name)!;
          return { "what happens": said, answer: SAID[found.result], "rides shown": String(found.rides) };
        })}
      />
      <Simulated />
    </div>
  );
}
