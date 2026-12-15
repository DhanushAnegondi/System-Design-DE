// What a page sends its player repeats the same flat rows many times over, too far apart for gzip to see
// (the Delta page's five table reads are one list five times). `pack` keeps each row once, stored by column;
// `unpack` rebuilds the same value in the browser. Client safe.

/** A shape's keys, then one column of values per key. */
type Table = [keys: string[], ...columns: unknown[][]];
// `unpacked` is never set: it only remembers the type that comes back.
export type Packed<T> = { packed: Table[]; value: unknown; readonly unpacked?: T };

const REF = "§";

const isPlain = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
// Two keys cost about as much as the reference that would replace them.
const isRow = (value: Record<string, unknown>) => Object.keys(value).length > 2 && Object.values(value).every((v) => v === null || typeof v !== "object");

export function pack<T>(value: T): Packed<T> {
  const shapes = new Map<string, { keys: string[]; rows: Map<string, { values: unknown[]; refs: { [REF]: number }[] }> }>();
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk);
    if (!isPlain(node)) return node;
    if (REF in node) throw new Error(`pack: a value already has the key ${REF}`);
    if (!isRow(node)) return Object.fromEntries(Object.entries(node).map(([key, v]) => [key, walk(v)]));
    const keys = Object.keys(node);
    const signature = JSON.stringify(keys);
    const shape = shapes.get(signature) ?? { keys, rows: new Map() };
    shapes.set(signature, shape);
    const values = Object.values(node);
    const text = JSON.stringify(values);
    const row = shape.rows.get(text) ?? { values, refs: [] };
    shape.rows.set(text, row);
    const ref = { [REF]: -1 };
    row.refs.push(ref);
    return ref;
  };
  const packedValue = walk(value);
  let index = 0;
  const packed = [...shapes.values()].map(({ keys, rows }): Table => {
    const all = [...rows.values()];
    for (const row of all) {
      for (const ref of row.refs) ref[REF] = index;
      index += 1;
    }
    return [keys, ...keys.map((_, column) => all.map((row) => row.values[column]))];
  });
  return { packed, value: packedValue };
}

const isPacked = <T>(input: T | Packed<T>): input is Packed<T> => isPlain(input) && Array.isArray(input.packed) && "value" in input;

/** The value `pack` was given. Anything that was not packed is returned as it is. */
export function unpack<T>(input: T | Packed<T>): T {
  if (!isPacked(input)) return input;
  const rows = input.packed.flatMap(([keys, ...columns]) => columns[0].map((_, row) => keys.map((key, column) => [key, columns[column][row]] as const)));
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk);
    if (!isPlain(node)) return node;
    // A fresh object each time, as parsing the unpacked JSON would give.
    if (REF in node) return Object.fromEntries(rows[node[REF] as number]);
    return Object.fromEntries(Object.entries(node).map(([key, v]) => [key, walk(v)]));
  };
  return walk(input.value) as T;
}
