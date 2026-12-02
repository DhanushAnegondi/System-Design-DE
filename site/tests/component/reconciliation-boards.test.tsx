import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { reconciliationBoards } from '@/components/stages/source-target-reconciliation/boards';
vi.mock('next/font/google', () => ({ IBM_Plex_Mono: () => ({ className: 'plex' }) }));
afterEach(cleanup);
function words(id: string) {
  const board = reconciliationBoards.find((entry) => entry.id === id)!;
  const { container } = render(<>{board.content}</>);
  return [...container.querySelectorAll('.sd-board-wide text')].map((t) => t.textContent).join(' | ');
}
it('presents four planned boards', () => {
  expect(reconciliationBoards.map((b) => b.id)).toEqual(['gates', 'checks', 'sql', 'backfill']);
});
it('shows naive rerun and backfill checks', () => {
  const text = words('checks');
  // One panel per check; its table is drawn column by column: source then target, per column.
  for (const [name, verdict, source, target] of [
    ['load-0001', 'checks pass', '155 | 155 | 27476.56 | 0 | 0', '155 | 155 | 27476.56 | 0 | 0'],
    ['load-0002', 'checks pass', '158 | 158 | 28055.68 | 0 | 0', '158 | 158 | 28055.68 | 0 | 0'],
    ['idempotent rerun', 'checks pass', '160 | 160 | 28230.95 | 0 | 0', '160 | 160 | 28230.95 | 0 | 0'],
    ['naive rerun', 'differences found', '160 | 160 | 28230.95 | 0 | 0', '180 | 160 | 31087.78 | 0 | 20'],
    ['backfill', 'differences found', '160 | 160 | 28230.95 | 0 | 0', '154 | 154 | 27330.18 | 6 | 6'],
  ]) expect(text).toContain(`${name} | ${verdict} | check | rows | distinct orders | sum amount | key diff | row diff | source | ${source} | target | ${target}`);
});
it('shows all six captured missing orders and marks the filter proposed', () => {
  const text = words('backfill');
  for (const id of ['ord_4830', 'ord_4851', 'ord_4872', 'ord_4893', 'ord_4914', 'ord_4935']) expect(text).toContain(id);
  expect(text.toLowerCase()).toContain('proposed');
});
it('explains set versus multiset comparisons and exact money', () => {
  const text = words('sql');
  for (const value of ['except all', 'EXCEPT removes copies', 'coalesce', 'numeric', 'ord_5012']) expect(text).toContain(value);
});

