import type { Metadata } from "next";
import { SiteLink } from "@/components/page/link";
import { PillButton } from "@/components/proto/controls/pill-button";
import entry from "@/lab/entries/c20";
import { LabFrame } from "@/lab/lab-frame";
import fixture from "../../../../tests/fixtures/lab/c20.json";

export const metadata: Metadata = {
  title: "Pill buttons C20",
};

// The prototype's 12x12 icons.
const icons: Record<string, string> = { pause: "M4 2v8M8 2v8", play: "M3.5 2.2v7.6l6-3.8z" };

type Pill = { id: string; text: string; label?: string; icon?: string; pressed?: boolean; disabled?: boolean };

export default function C20Page() {
  const pills: Pill[] = fixture.pills;
  return (
    <LabFrame
      entry={entry}
      hint={
        <>
          These are button states;{" "}
          <SiteLink href="/kit/c3/" className="inline-flex underline underline-offset-4">
            try playback in C3
          </SiteLink>
          .
        </>
      }
    >
      {/* One parity state, so the page is the same with or without ?state=default. */}
      <div data-parity-state="default" className="mt-8 flex flex-wrap gap-x-2 gap-y-4">
        {pills.map((pill) => (
          <PillButton key={pill.id} aria-label={pill.label} pressed={pill.pressed} disabled={pill.disabled}>
            {pill.icon && (
              <svg viewBox="0 0 12 12" aria-hidden="true">
                <path d={icons[pill.icon]} />
              </svg>
            )}
            {pill.text}
          </PillButton>
        ))}
      </div>
    </LabFrame>
  );
}
