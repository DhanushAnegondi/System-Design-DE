"use client";

// Two in-text controls over the computed figures: a rule across time, and the ratio by plan at one month end.
import { useState } from "react";
import { Rows } from "@/components/page/data-blocks";
import { Segmented } from "@/components/proto/controls/segmented";
import { computed, fmt, MONTHS } from "./scenes";

const RULES = {
  sum: "Sum of the three month ends",
  closing: "Closing, 30 September",
  average: "Average of the three month ends",
} as const;

export function AcrossTime() {
  const [rule, setRule] = useState<keyof typeof RULES>("sum");
  const [account, setAccount] = useState("all");
  const values = account === "all" ? computed.across_time.all : computed.across_time.accounts[account as "1001" | "1006"];
  return (
    <div className="mt-4 flex min-w-0 flex-col items-start gap-3">
      <Segmented label="Rule across time" variant="pills" value={rule} onChange={(v) => setRule(v as keyof typeof RULES)} options={Object.keys(RULES).map((value) => ({ value, label: value }))} />
      <Segmented label="Which accounts" variant="pills" value={account} onChange={setAccount} options={[{ value: "all", label: "all accounts" }, { value: "1001", label: "1001" }, { value: "1006", label: "1006" }]} />
      <p data-said="" className="font-medium">
        {RULES[rule]} for {account === "all" ? "all accounts" : `account ${account}`}: {fmt(values[rule])}
      </p>
    </div>
  );
}

const PLANS = ["annual", "starter", "team"] as const;

export function ByPlan() {
  const [key, setKey] = useState<(typeof MONTHS)[number]["key"]>("20260930");
  const month = computed.months[key];
  const row = (plan: string, f: typeof month.total) => ({
    plan,
    accounts: String(f.accounts),
    paying: String(f.paying),
    "MRR (EUR)": fmt(f.mrr),
    "MRR per paying account": fmt(f.per_paying_account),
  });
  return (
    <div className="mt-4 min-w-0">
      <Segmented label="Month end" variant="pills" value={key} onChange={(v) => setKey(v as typeof key)} options={MONTHS.map((m) => ({ value: m.key, label: m.short }))} />
      <Rows caption="By plan at the month end" rows={[...PLANS.map((plan) => row(plan, month.plans[plan])), row("total", month.total)]} />
      <p data-said="">
        Average of the plan figures: {fmt(month.average_of_plan_ratios)}. The ratio of the totals: {fmt(month.total.per_paying_account)}. Divided by all {month.total.accounts} accounts: {fmt(month.total.per_account)}.
      </p>
    </div>
  );
}
