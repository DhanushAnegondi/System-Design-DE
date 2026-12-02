// The lesson's two tables (content/claims/c1b.md claims 3, 4 and 9).
import { Rows } from "@/components/page/data-blocks";
import { HOUR, n, PER_CONSUMER, RATE } from "./scenes";

export function KeyChoices() {
  const row = (key: string, order: string, load: string) => ({ Key: key, "Order kept": order, Load: load });
  return (
    <Rows
      stack={false}
      caption="Three ways to key a ride event"
      rows={[
        row("ride id", "each ride", "spread over rides"),
        row("station id", "each station", "busy stations pile up"),
        row("no key", "not promised", "switches now and then"),
      ]}
    />
  );
}

/** Events that wait when every consumer is down for an hour at peak. */
const BACKLOG = RATE * HOUR;

export function CatchUp() {
  return (
    <Rows
      stack={false}
      caption="After a one-hour outage"
      rows={[10, 12, 24].map((consumers) => {
        const spare = consumers * PER_CONSUMER - RATE;
        const seconds = BACKLOG / spare;
        return {
          Consumers: String(consumers),
          "Spare a second": n(spare),
          "To catch up": spare <= 0 ? "never" : seconds >= HOUR ? `${seconds / HOUR} hours` : `about ${Math.round(seconds / 60)} minutes`,
        };
      })}
    />
  );
}
