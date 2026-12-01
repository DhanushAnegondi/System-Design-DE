import type { ReactNode } from "react";
import { Board, HeaderBox, MiniTable, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { capture, held, v2 } from "./scenes";

const width = 288;
const [left, middle, right] = [20, 356, 692];
const { s2, s8 } = capture;

function panel(x: number, label: string, children: ReactNode, nextLabel?: string): BoardProps["panels"][number] {
  return {
    id: label, label, x, y: 64, width, height: 214, nextLabel,
    content: <HeaderBox width={width} height={214} title={[label]}>{children}</HeaderBox>,
  };
}

const Lines = ({ lines, y }: { lines: readonly string[]; y: number }) => lines.map((line, i) => <text key={line} x={12} y={y + i * 20}>{line}</text>);

const wires = [
  { id: "first", points: [[308, 152], [356, 152]] },
  { id: "second", points: [[644, 152], [692, 152]] },
] as const;

const swap = (
  <Board
    title="Build beside, then switch" height={336}
    description="A new price list is built beside the live one, checked, and then the view is pointed at it."
    panels={[
      panel(left, "Build rates_v2", <>
        <MiniTable x={12} y={68} widths={[132, 132]} headers={["Zone", "Cents a minute"]} rows={v2.map(([zone, cents]) => ({ cells: [zone, cents] }))} />
        <Lines y={188} lines={["Riders still read rates_v1."]} />
      </>, "Check"),
      panel(middle, "Check it", <Lines y={86} lines={["our rules:", "all three zones present", "one price per zone", "every price above zero", "a failed version", "is not published"]} />, "Switch"),
      panel(right, "Switch", <Lines y={86} lines={["in one transaction:", "record the live version", "replace current_rates", `${held(s2.release)}`]} />),
    ]}
    wires={wires}
  />
);

const waiting = (
  <Board
    title="A swap that has to wait" height={336}
    description="A reader in an open transaction holds up the swap, and a new reader then waited behind the swap."
    panels={[
      panel(left, "Old reader", <Lines y={86} lines={["has read the view", "transaction still open"]} />, "Holds up"),
      panel(middle, "Swap", <Lines y={86} lines={["1 s lock_timeout:", `gave up, ${s8.with_timeout.sqlstate}`, "no timeout, waits for:", String(s8.waiting_lock[0])]} />, "Holds up"),
      panel(right, "New reader", <Lines y={86} lines={["1 s lock_timeout:", `gave up, ${s8.new_reader.sqlstate}`, "while the swap waited"]} />),
    ]}
    wires={wires}
  />
);

export const swapBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  { id: "swap", label: "The swap", caption: "Publishing changes what the view reads, not the rows of either version.", content: swap },
  { id: "waiting", label: "Waiting", caption: "One long transaction can make both the swap and new readers wait.", content: waiting },
];
