import { Board, CodeBox, HeaderBox, MiniTable, type BoardDeckProps, type BoardProps } from '@/components/boards';
import data from '@/generated/reconciliation/source-target-reconciliation.json';
import { failing, walkId, type Moment } from './steps';

const moments: Moment[] = data.moments;
const find = (id: string) => {
  const result = moments.find((moment) => walkId(moment) === id);
  if (!result) throw new Error(`Missing reconciliation moment: ${id}`);
  return result;
};
const naive = find('naive-load-0003-run2');
const backfill = find('backfill-commit');
const lines = (items: string[], x = 150, y = 78) => items.map((line, i) => <text key={line} x={x} y={y + i * 19} textAnchor="middle">{line}</text>);
const panel = (id: string, label: string, x: number, y: number, width: number, height: number, content: React.ReactNode, nextLabel?: string) => ({ id, label, x, y, width, height, content, nextLabel });
const gatePanels: BoardProps['panels'] = [
  panel('source', 'Source orders', 20, 72, 200, 165, <HeaderBox width={200} height={165} title={['SOURCE', 'public.orders']}>{lines(['Export a snapshot', 'Extract the rows'], 100, 88)}</HeaderBox>, 'Extract'),
  panel('pre', 'Pre-publish gate proposed', 270, 72, 210, 165, <HeaderBox width={210} height={165} title={['GATE 1', 'before publish']} muted>{lines(['Check candidate data', 'Failure blocks publish', 'Proposed'], 105, 82)}</HeaderBox>, 'Publish'),
  panel('target', 'Target orders', 530, 72, 200, 165, <HeaderBox width={200} height={165} title={['TARGET', 'db.orders']}>{lines(['Load the rows', 'Readers see published data'], 100, 88)}</HeaderBox>, 'Compare'),
  panel('post', 'Post-publish gate proposed', 780, 72, 200, 165, <HeaderBox width={200} height={165} title={['GATE 2', 'after publish']} muted>{lines(['Check published data', 'Alert and repair', 'Proposed'], 100, 82)}</HeaderBox>),
];
const ids = ['load-0001', 'load-0002', 'load-0003-run2', 'naive-load-0003-run2', 'backfill-commit'];
const labels = ['load-0001', 'load-0002', 'idempotent rerun', 'naive rerun', 'backfill'];
const checkPanels = ids.map((id, i) => {
  const m = find(id);
  // As in compare.tsx: for the two diffs each side counts what only it holds.
  const only = (side: string) => String(m.row_diff_rows.filter((r) => r.side === side).length);
  const rows = [
    { cells: ['rows', m.source.rows, m.target.rows] },
    { cells: ['distinct orders', m.source.orders, m.target.orders] },
    { cells: ['sum amount', m.source.amount, m.target.amount] },
    { cells: ['key diff', String(m.missing.length), String(m.unexpected.length)] },
    { cells: ['row diff', only('missing_in_target'), only('extra_in_target')] },
  ];
  return panel(id, labels[i], 20 + (i % 3) * 325, 65 + Math.floor(i / 3) * 230, 300, 208,
    <HeaderBox width={300} height={208} title={[labels[i], failing(m).length ? 'differences found' : 'checks pass']}><MiniTable x={10} y={60} widths={[120, 80, 80]} headers={['check', 'source', 'target']} rows={rows} rowHeight={25} headerHeight={20} /></HeaderBox>);
});
const sqlPanels: BoardProps['panels'] = [
  panel('totals', 'Counts and sums SQL excerpt', 20, 65, 300, 205, <HeaderBox width={300} height={205} title={['SQL', 'counts and exact money']}><CodeBox x={10} y={62} width={280} lines={['count(*) as row_count,', 'count(distinct order_id)', '  as order_count,', 'coalesce(sum(amount), 0)', '  as amount']} />{lines(['amount uses exact numeric'], 150, 170)}</HeaderBox>),
  panel('keys', 'Key diff SQL excerpt', 350, 65, 300, 205, <HeaderBox width={300} height={205} title={['SQL', 'keys: set difference']}><CodeBox x={10} y={62} width={280} lines={['select order_id from source', 'except', 'select order_id from target']} />{lines(['EXCEPT removes copies', 'Run both directions for keys'], 150, 153)}</HeaderBox>),
  panel('rows', 'Row diff SQL excerpt', 680, 65, 300, 205, <HeaderBox width={300} height={205} title={['SQL', 'rows: count copies']}><CodeBox x={10} y={62} width={280} lines={['select * from target_rows', 'except all', 'select * from source_rows']} />{lines([`${naive.row_diff} extra rows on naive rerun`, 'Includes repeated ord_5012'], 150, 153)}</HeaderBox>),
  panel('python', 'Python parity', 180, 300, 300, 170, <HeaderBox width={300} height={170} title={['PYTHON', 'counts and key differences']}><CodeBox x={10} y={62} width={280} lines={['"rows": len(rows),', 'source_keys - target_keys']} />{lines(['Decimal for money', 'Python check covers totals and keys'], 150, 135)}</HeaderBox>),
  panel('excerpt', 'Duplicate example', 520, 300, 300, 170, <HeaderBox width={300} height={170} title={['OUTPUT', 'extra in target']}><MiniTable x={10} y={62} widths={[105, 80, 95]} headers={['order', 'status', 'amount']} rows={naive.row_diff_rows.filter((r) => r.order_id === 'ord_5012').map((r) => ({ cells: [r.order_id, r.status, r.amount] }))} rowHeight={24} headerHeight={20} /></HeaderBox>),
];
const backfillPanels: BoardProps['panels'] = [
  panel('missing', 'Missing orders after backfill', 100, 65, 340, 260, <HeaderBox width={340} height={260} title={['BACKFILL', 'missing from target']}><MiniTable x={10} y={62} widths={[110, 110, 100]} headers={['order', 'status', 'amount']} rows={backfill.missing.map((r) => ({ cells: [r.order_id, r.status, r.amount] }))} rowHeight={27} headerHeight={22} /></HeaderBox>, 'Apply same rule'),
  panel('filter', 'Proposed source filter', 560, 65, 340, 260, <HeaderBox width={340} height={260} title={['SOURCE FILTER', 'proposed']} muted>{lines(['Exclude quickly cancelled orders', 'from the corrected day.', 'Compare eligible source rows', 'with unchanged diff SQL.', 'A rule is preferable to an ID list.'], 170, 89)}<CodeBox x={10} y={190} width={320} lines={["status = 'cancelled'", "updated_at - placed_at <= interval '1 hour'"]} /></HeaderBox>),
];
export const reconciliationBoards: BoardDeckProps['boards'] = [
  { id: 'gates', label: 'Gates', caption: 'A pre-publish check can block a bad candidate; a post-publish check finds it after readers can see it. Both gates are proposed.', content: <Board title="Where reconciliation runs" description="Source orders are extracted, loaded and checked before or after publication. The gates are proposed." panels={gatePanels} height={280} wires={[{ id: 'a', points: [[220, 150], [270, 150]] }, { id: 'b', points: [[480, 150], [530, 150]] }, { id: 'c', points: [[730, 150], [780, 150]] }]} /> },
  { id: 'checks', label: 'Check depths', caption: 'The naive rerun passes distinct keys and key diff, but row counts, sums and row diff reveal extra copies.', content: <Board title="Compare loads" description="Five states compare source and target row counts, distinct orders, amount sums, key differences and row differences." panels={checkPanels} height={540} /> },
  { id: 'sql', label: 'SQL and Python', caption: 'EXCEPT ignores extra copies; EXCEPT ALL counts them. Python checks totals and key differences using Decimal.', content: <Board title="From checks to evidence" description="SQL and Python excerpts show counts, exact money and key differences; EXCEPT ALL exposes duplicate rows." panels={sqlPanels} height={500} /> },
  { id: 'backfill', label: 'Backfill', caption: 'The backfill removes quickly cancelled orders. A proposed matching source filter makes the comparison reflect the same business rule.', content: <Board title="Expected business-rule drift" description="Six cancelled orders missing after backfill and a proposed source filter." panels={backfillPanels} height={360} wires={[{ id: 'filter', points: [[440, 195], [560, 195]] }]} /> },
];
