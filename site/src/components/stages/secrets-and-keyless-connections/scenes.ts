// One database password rotated, single user or alternating users (content/claims/p24.md claims 9-12, the fixed input
// table). Worked out from the rules, not from a run.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

export type Users = "single" | "alternating";
export type Login = { user: string; password: string };

export const MOMENTS = [
  { title: "Create a pending password", text: "A new password is saved in the secret as a pending version, and the database has not changed." },
  { title: "Set it in the database", text: "The database takes the new password first, while a read of the secret still returns the current version." },
  { title: "Test the pending password", text: "The pending login is tried against the database before anything points readers at it." },
  { title: "Move the current label", text: "The current label moves to the tested version, so the next read of the secret returns it." },
];

/** What the database, the secret and the application hold after `index` steps. */
export function rotation(index: number, users: Users) {
  const old: Login = users === "single" ? { user: "app user", password: "pw1" } : { user: "user A", password: "pw1" };
  const next: Login = { user: users === "single" ? old.user : "user B", password: "pw2" };
  const database: Record<string, string> = users === "single" ? { [old.user]: old.password } : { [old.user]: old.password, [next.user]: "pw0" };
  if (index >= 2) database[next.user] = next.password;
  const current = index >= 4 ? next : old;
  const accepts = (login: Login) => database[login.user] === login.password;
  return {
    database,
    current,
    pending: index >= 1 && index < 4 ? next : null,
    previous: index >= 4 ? old : null,
    tested: index === 3 && accepts(next),
    newAccepted: accepts(current),
    /** A client that read the secret before the rotation and still holds that value. */
    cached: old,
    cachedAccepted: accepts(old),
  };
}

export const scene: Scene = {
  id: "secrets-and-keyless-connections",
  name: "One database password rotated",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...MOMENTS.map((m, i) => ({ id: `moment-${i + 1}`, title: m.title, text: m.text, zones: [], at: {} })),
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "One rotation, four steps" }] };
