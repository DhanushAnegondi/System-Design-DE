import { BoardDeck } from "@/components/boards";
import type { TopicParts } from "@/components/page/topic-page";
import { Reveal } from "@/components/page/reveal";
import { methodBoards } from "./boards";
import { ASSUMED, size, trace } from "./scenes";
import { MethodStage } from "./stage";

const num = (v: number) => v.toLocaleString("en-US");

function Sizing() {
  const n = size();
  const rows = [
    ["fridges", `${num(ASSUMED.stores)} stores x ${ASSUMED.fridgesPerStore}`, num(n.fridges)],
    ["readings a second", `${num(n.fridges)} / ${ASSUMED.secondsBetweenReadings} s`, num(n.perSecond)],
    ["readings a day", `${num(n.perSecond)} x 86,400 s`, num(n.perDay)],
    ["raw a day", `x ${ASSUMED.bytesPerReading} bytes`, `${n.gbPerDay} GB`],
    ["raw kept", `x ${ASSUMED.keptDays} days`, `${n.tbTwoYears} TB`],
  ];
  return (
    <dl className="mt-4 flex flex-col gap-2 font-mono text-mono-md">
      {rows.map(([what, how, value]) => (
        <div key={what} className="flex flex-wrap justify-between gap-x-4 border-b border-lo pb-2">
          <dt>
            {what}
            <span className="ml-2 text-muted-foreground">{how}</span>
          </dt>
          <dd className="ml-auto">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function parts(): TopicParts {
  return {
    trace,
    lede: "Run a design interview in six steps: answer each once, briefly, then go deep where it is asked.",
    walk: { label: "Interview method walkthrough", empty: "A one-line prompt and an empty board.", fit: true },
    boards: <BoardDeck label="Interview method boards" boards={methodBoards} />,
    stage: <MethodStage />,
    components: { Sizing, Reveal },
  };
}
