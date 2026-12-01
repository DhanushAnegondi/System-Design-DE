"use client";

// The idempotency page's own ledger drawing (340 units wide, so it reads at card width), one frame a line.
import { useEffect } from "react";
import { trace } from "@/components/stages/idempotency-keys/scenes";
import { KeysStage } from "@/components/stages/idempotency-keys/stage";
import { PlayerProvider, usePlayer } from "@/player/provider";

function Follow({ line }: { line: number }) {
  const { seek, reset } = usePlayer();
  // Line 0 is the stored award (before step 0); line 1 is trace step 0, and so on.
  useEffect(() => (line > 0 ? seek(line - 1) : reset()), [line, seek, reset]);
  // These four frames hold at most two rows.
  return <KeysStage height={228} />;
}

export default function KeysModel({ line }: { line: number }) {
  return (
    <PlayerProvider trace={trace}>
      <Follow line={line} />
    </PlayerProvider>
  );
}
