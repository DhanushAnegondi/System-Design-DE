"use client";

// The Iceberg block's drawing alone, replaying the captured first commit of db.orders: one trace step a line.
import { blockModel } from "@/components/proto/iceberg/iceberg-block/model";
import { Scene, stepLength } from "@/components/proto/iceberg/iceberg-block/scene";
import { VIEWS } from "@/components/proto/iceberg/iceberg-block/views";
import views from "@/generated/preview/iceberg.json";
import captured from "@/generated/traces/concept-commit-overwrite.json";
import type { Trace } from "@/player/types";
import { stateAfter, useLineClock } from "./replay";

const trace = captured as unknown as Trace;

/** `line` is the lit process line, -1 before the first: the table is then only created (trace step 0). */
export default function IcebergModel({ line }: { line: number }) {
  const index = line + 1;
  const model = blockModel(trace, index, stateAfter(trace, index), views);
  const clock = useLineClock(line, stepLength(model));
  return (
    // Cropped to the open block and its layer names, which are drawn larger here; file name patterns are left out.
    <svg viewBox="232 66 520 570" className="block h-80 w-full [&_text]:text-[24px] [&_text+text]:hidden">
      <Scene model={model} angles={VIEWS["3d"].camera} ex={1} clock={clock} selected={null} focusable={false} itemProps={() => ({})} />
    </svg>
  );
}
