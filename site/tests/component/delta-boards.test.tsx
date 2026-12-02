import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { deltaBoards } from '@/components/stages/delta-log-same-commit/boards';
import type { Trace } from '@/player/types';
vi.mock('next/font/google', () => ({ IBM_Plex_Mono: () => ({ className: 'plex' }) }));
afterEach(cleanup);

const data = (path: string) => JSON.parse(readFileSync(join(process.cwd(), '..', 'data/orders', path), 'utf8'));
const trace = data('captured/traces/delta-transaction-log.json') as Trace;
const views = Object.fromEntries([0, 1, 2, 3, 4].map((v) => {
  const ref = `captured/delta/commits/0000000000000000000${v}.json`;
  return [ref, data(ref)];
}));
const boards = () => deltaBoards(trace, views);
function words(id: string) {
  const { container } = render(<>{boards().find((b) => b.id === id)!.content}</>);
  return container.querySelector('.sd-board-wide')!.textContent!;
}
const has = (id: string, values: string[]) => {
  const text = words(id);
  for (const value of values) expect(text, value).toContain(value);
  expect(text).not.toMatch(/[A-Za-z]:[\/]|file:\/\/|\/Users\//);
};

// Expected values read by hand from data/orders/captured/delta/commits and the trace captions.
it('presents the four planned boards', () => {
  expect(boards().map((b) => b.id)).toEqual(['log', 'copy', 'replay', 'compare']);
});
it('shows the log folder and the captured actions', () => {
  has('log', ['_delta_log', '00000000000000000000.json', '00000000000000000004.json', 'commitInfo', 'protocol', 'metaData',
    'CREATE TABLE', 'MERGE', '"add"', '"remove"', 'e446c3e1', '0f117507', '8658', '9483']);
});
it('shows what each rewrite copied', () => {
  has('copy', ['151', '153', '158', '160', '149', '154', '4 updated', '3 inserted', '5 updated', '2 inserted']);
});
it('shows the live file per version, the old read and the VACUUM boundary', () => {
  has('replay', ['v0', 'v4', 'e446c3e1', 'df9d633d', '155', 'Read v1', '7 days', '_last_checkpoint']);
});
it('compares with Iceberg and sets both side by side', () => {
  has('compare', ['Delta Lake', 'Apache Iceberg', 'Manifest', 'catalog', 'VACUUM']);
});
