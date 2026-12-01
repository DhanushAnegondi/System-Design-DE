"use client";

// Three places for the same context: what the value holds, and what a reader written before gets.
import { useState } from "react";
import { Code, Rows } from "@/components/page/data-blocks";
import { Segmented } from "@/components/proto/controls/segmented";
import { capture, PAYMENTS } from "./scenes";

const CHOICES = [
  { value: "header", label: "Header" },
  { value: "envelope", label: "Envelope" },
  { value: "column", label: "Column" },
];
const { s1, s2 } = capture;
const old = `${s1.with_headers.old_reader} cents`;

export function Places() {
  const [place, setPlace] = useState("header");
  const envelope = place === "envelope";
  const [first] = PAYMENTS;
  return (
    <div className="mt-4 min-w-0">
      <Segmented label="Where the context goes" variant="pills" value={place} onChange={setPlace} options={CHOICES} />
      <p>The value of the message, which is the part a reader opens:</p>
      <pre className="mt-2 rounded-md bg-plate p-3 font-mono text-mono-sm whitespace-pre-wrap">
        <code data-value="">{envelope ? s2.value : s1.with_headers.value}</code>
      </pre>
      {place === "header" && (
        <>
          <p>Beside the value, as headers:</p>
          <Code>{s1.with_headers.headers.map(([key, value]) => `${key}: ${value}`).join("\n")}</Code>
        </>
      )}
      {place === "column" && (
        <Rows caption="The row the loader keeps for e1" rows={[{ event_id: first.id, cents: String(first.amount), producer: first.producer, offset: String(first.offset) }]} />
      )}
      <p data-reader="" role="status">
        {place === "header" && `A reader written before asks for amount_cents and still gets ${old}.`}
        {envelope && "A reader written before asks for amount_cents at the top and finds no amount there."}
        {place === "column" && `The reader still gets ${old}. The extra facts live in the table, ready to be queried later.`}
      </p>
    </div>
  );
}
