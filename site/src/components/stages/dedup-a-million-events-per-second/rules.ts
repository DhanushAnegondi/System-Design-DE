import capture from "@/generated/patterns/g21.json";

export { capture };
export const count = (value: number) => value.toLocaleString("en-US");
export const gb = (bytes: number) => `${count(bytes / 1e9)} GB`;
export const mb = (bytes: number) => `${count(bytes / 1e6)} MB`;
export const percent = (hits: number, tries: number) => `${((100 * hits) / tries).toFixed(5)}%`;
export const atPeak = (events: number) => Math.round((events / capture.events) * capture.sizing.rate);
