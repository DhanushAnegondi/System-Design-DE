// Keyboard map (03 section 3.8). Shift + arrows (orbit) and Esc (close card) belong to the components.
export type PlayerCommand = "toggle" | "next" | "prev" | "reset" | "last" | "speed1" | "speed2";

const keys = new Map<string, PlayerCommand>([
  [" ", "toggle"],
  ["k", "toggle"],
  ["arrowright", "next"],
  ["l", "next"],
  ["arrowleft", "prev"],
  ["j", "prev"],
  ["home", "reset"],
  ["end", "last"],
  ["1", "speed1"],
  ["2", "speed2"],
]);

type Pressed = Pick<KeyboardEvent, "key" | "shiftKey" | "altKey" | "ctrlKey" | "metaKey">;

export function playerKey(e: Pressed): PlayerCommand | null {
  if (e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return null;
  return keys.get(e.key.toLowerCase()) ?? null;
}
