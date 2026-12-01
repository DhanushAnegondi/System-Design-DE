import type { ReactNode } from "react";
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { computed, fmt } from "./scenes";


function panel(x: number, width: number, label: string, lines: readonly string[]): BoardProps["panels"][number] {
  return {
    id: label, label, x, y: 64, width, height: 190,
    content: (
      <HeaderBox width={width} height={190} title={[label]}>
        {lines.map((line, i): ReactNode => <text key={line} x={12} y={86 + i * 20}>{line}</text>)}
      </HeaderBox>
    ),
  };
}

const { sum, closing, average } = computed.across_time.all;
const three = (
  <Board
    title="Three figures named MRR" height={312}
    description="Adding three month ends, taking the last one and averaging them give different figures."
    panels={[
      panel(20, 288, "Every row added", [fmt(sum), "three month ends", "in one total"]),
      panel(356, 288, "Closing", [fmt(closing), "30 September only"]),
      panel(692, 288, "Average", [fmt(average), "of three month ends"]),
    ]}
    wires={[]}
  />
);

const september = computed.months["20260930"];
const ratios = (
  <Board
    title="Divide after adding up" height={312}
    description="The average of the three plan figures differs from total MRR divided by all paying accounts."
    panels={[
      panel(180, 288, "Average of plans", [
        ...Object.entries(september.plans).map(([plan, f]) => `${plan} ${fmt(f.per_paying_account)}`),
        `average ${fmt(september.average_of_plan_ratios)}`,
      ]),
      panel(532, 288, "Ratio of totals", [`MRR ${fmt(september.total.mrr)}`, `paying accounts ${september.total.paying}`, `per account ${fmt(september.total.per_paying_account)}`]),
    ]}
    wires={[]}
  />
);

export const boards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  { id: "three", label: "Three figures", caption: "Each figure is correct for some question, so each needs its own name.", content: three },
  { id: "ratios", label: "Two ratios", caption: "In September, only the ratio of the totals describes every paying account.", content: ratios },
];
