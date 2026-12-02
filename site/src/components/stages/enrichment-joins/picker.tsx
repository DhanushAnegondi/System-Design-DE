"use client";

// Pick a join and see what the same four rides get from it.
import { useState } from "react";
import { Rows } from "@/components/page/data-blocks";
import { Segmented } from "@/components/proto/controls/segmented";
import { Simulated } from "@/components/proto/readouts/simulated";
import { capture, paidAt, time } from "./scenes";

const CHOICES = [
  { value: "static", label: "Static" },
  { value: "streaming", label: "Streaming" },
  { value: "temporal", label: "Temporal" },
];
const CAPTION = {
  static: "Static join: price when the ride is handled",
  temporal: "Temporal join: price when the ride ended",
};

export function WhichPrice() {
  const [value, setValue] = useState<"static" | "streaming" | "temporal">("static");
  const join = value === "streaming" ? undefined : capture[value];
  return (
    <div className="mt-4 min-w-0">
      <Segmented label="Which join" variant="pills" value={value} onChange={(v) => setValue(v as typeof value)} options={CHOICES} />
      <Simulated />
      {join ? (
        <>
          <Rows
            key={value}
            caption={CAPTION[value as "static" | "temporal"]}
            rows={join.left.map((r) => ({ ride: r.ride, zone: r.zone, price: String(r.cents_per_minute ?? "empty"), cents: String(r.cents ?? "empty") }))}
          />
          <p>Total of the priced rides: {join.total} cents.</p>
        </>
      ) : (
        <Rows
          key={value}
          caption="Streaming join: payment within 10 minutes of the ride's end"
          rows={capture.rides.map((r) => ({
            ride: r.ride,
            ended: time(r.ended),
            paid: paidAt(r.ride) ? time(paidAt(r.ride)!) : "none",
            result: capture.interval.some(([ride]) => ride === r.ride) ? "matched" : "no match",
          }))}
        />
      )}
    </div>
  );
}
