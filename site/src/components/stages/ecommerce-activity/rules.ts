// The counting rules and the sizes of the shopper-event question, from content/claims/g18.md. Nothing is run: the
// messages are an illustration of the rules, the sizes arithmetic from assumed inputs.

export const STEPS = ["view", "add", "checkout", "confirmation"] as const;
export type Message = { id: string; step: (typeof STEPS)[number] };

// Visit v-81: the five events that reach us, in order. The sixth message, the confirmation, is blocked.
export const MESSAGES: Message[] = [
  { id: "e1", step: "view" },
  { id: "e2", step: "view" },
  { id: "e3", step: "add" },
  { id: "e3", step: "add" },
  { id: "e4", step: "checkout" },
];

/**
 * The state after `n` moments: 1 to 5 an event arrives, 6 the order is paid, 7 the night's export has loaded it and the hourly rebuild has run.
 * One visit, all within the 7 day window, so one kept row per event id.
 */
export function visitState(n: number) {
  const arrived = MESSAGES.slice(0, n);
  const kept = new Map(arrived.map((m) => [m.id, m.step]));
  const loaded = n >= 7;
  return {
    kept: kept.size,
    // One visit, so each step has it or does not.
    visits: STEPS.map((step) => ([...kept.values()].includes(step) ? 1 : 0)),
    // The live path counts messages, resends included.
    liveAdds: arrived.filter((m) => m.step === "add").length,
    orders: loaded ? "1" : "not loaded",
    // No confirmation event is held for the one paid order.
    capture: loaded ? "0 of 1" : "not shown",
  };
}

const VISITS = 1_000_000;
const EVENTS_PER_VISIT = 40;
const EVENT_BYTES = 1_000;
const PEAK = 10;
const SLOT_RATE = 2_000;
const ORDERS = 50_000;
const ORDER_BYTES = 1_000;

const perDay = VISITS * EVENTS_PER_VISIT;
const perSecond = Math.round(perDay / 86_400);
const peak = perSecond * PEAK;
const bytesPerDay = perDay * EVENT_BYTES;

export const SIZES = {
  perDay,
  perSecond,
  peak,
  bytesPerDay,
  rows90: bytesPerDay * 90,
  kafka7x3: bytesPerDay * 7 * 3,
  /** The hourly rebuild reads three days of event rows. */
  rebuild: perDay * 3,
  /** Rows one 5 minute MERGE brings on average, to the nearest hundred, and the kept ids it matches against. */
  merge: Math.round((perSecond * 300) / 100) * 100,
  matchIds: perDay * 7,
  slots: Math.ceil(peak / SLOT_RATE),
  slotsTen: Math.ceil((peak * 10) / SLOT_RATE),
  orderRows: ORDERS * 35,
  orderBytes: ORDERS * 35 * ORDER_BYTES,
  liveItems: STEPS.length * 1_440,
};
