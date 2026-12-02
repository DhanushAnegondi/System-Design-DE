"use client";

// The publish rule on the cases that matter, in three small groups. Answers and ride totals come from the capture.
import { useState } from "react";
import { Rows } from "@/components/page/data-blocks";
import { Segmented } from "@/components/proto/controls/segmented";
import { Simulated } from "@/components/proto/readouts/simulated";
import { capture } from "./scenes";

const GROUPS = {
  retries: {
    label: "Retries",
    caption: "Retries and a crash",
    cases: {
      retry_of_0740: "The 07:40 publish is tried again",
      replayed_0700_attempt: "The old 07:00 attempt arrives after 07:40",
      lower_attempt_same_set: "An older attempt number, same data",
      crash_before_commit_0740: "The 07:40 run dies before it commits",
    },
  },
  corrections: {
    label: "Corrections",
    caption: "West sends a correction",
    cases: {
      west_v2: "West version 2 says 12 rides",
      west_v1_after_v2: "West version 1 turns up after version 2",
      west_v2_other_content: "West version 2 again, now saying 11",
    },
  },
  sets: {
    label: "Missing zones",
    caption: "A new attempt with a different set of zones",
    cases: {
      strict_subset_new_attempt: "Stored all four. New lacks west",
      incomparable_same_size: "Stored lacks west. New lacks east",
      incomparable_smaller: "Stored lacks west. New: north, west",
    },
  },
} as const;

export function PublishCases() {
  const [value, setValue] = useState<keyof typeof GROUPS>("retries");
  const group = GROUPS[value];
  return (
    <div className="mt-4 min-w-0">
      <Segmented label="Cases to try" variant="pills" value={value} onChange={(v) => setValue(v as keyof typeof GROUPS)} options={Object.entries(GROUPS).map(([key, g]) => ({ value: key, label: g.label }))} />
      <Rows
        key={value}
        caption={group.caption}
        rows={Object.entries(group.cases).map(([name, said]) => {
          const found = capture.cases.find((c) => c.case === name)!;
          return { "what happens": said, answer: found.result, "rides shown": String(found.rides) };
        })}
      />
      <Simulated />
    </div>
  );
}
