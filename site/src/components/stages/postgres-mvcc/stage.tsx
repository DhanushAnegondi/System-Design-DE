"use client";

// Two fixed slots for the row's versions and two for the report's reads, so nothing moves while stepping.
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { MOMENTS, READY, readsOf } from "./scenes";

const box = (live: boolean) => `rounded-md border p-2 motion-safe:transition-colors motion-safe:duration-500 ${live ? "border-accent bg-(--accent-tint)" : "border-edge bg-plate"}`;

export function RowStage() {
  const step = useStep();
  const moment = MOMENTS[step ? step.index : -1] ?? READY;
  const [rc, rr] = readsOf(moment);
  // Slot 0 is the old version (made by 90), slot 1 the new one (made by 105); each stays in its place.
  const slots = [90, 105].map((xmin) => moment.versions.find((v) => v.xmin === xmin));

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-lg flex-col items-center gap-3 font-mono text-mono-sm max-sm:gap-2">
      <Simulated />
      <p className="m-0! text-center">Refund, transaction 105: {moment.refund}</p>
      <p className="m-0! text-muted-foreground">Rider r7, versions of one row</p>
      <ul className="m-0! grid w-full list-none! grid-cols-2 gap-2 pl-0!">
        {slots.map((version, i) => (
          <li
            key={i}
            data-version={version && `${version.credit},${version.xmin},${version.xmax}`}
            className={box(i === 1 && moment.live === "new")}
          >
            <p className="m-0! text-muted-foreground">{i === 0 ? "Old version" : "New version"}</p>
            {version ? (
              <>
                <p className="m-0! text-mono-md font-semibold">credit {version.credit}</p>
                <p className="m-0!">xmin {version.xmin}</p>
                <p className="m-0!">xmax {version.xmax}</p>
              </>
            ) : (
              <>
                <p className="m-0! text-mono-md text-muted-foreground">{i === 0 ? "removed" : "none yet"}</p>
                <p className="m-0!">&nbsp;</p>
                <p className="m-0!">&nbsp;</p>
              </>
            )}
          </li>
        ))}
      </ul>
      <p className="m-0! text-center text-muted-foreground">What a read of r7 made now would return</p>
      <div className="grid w-full grid-cols-2 gap-2 text-center">
        <div className={box(moment.live === "rc")}>
          <p className="m-0!">{rc}</p>
          <p data-rc="" className="m-0! text-mono-md font-semibold">{moment.rc}</p>
        </div>
        <div className={box(false)}>
          <p className="m-0!">{rr}</p>
          <p data-rr="" className="m-0! text-mono-md font-semibold">{moment.rr}</p>
        </div>
      </div>
    </div>
  );
}
