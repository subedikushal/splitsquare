import 'server-only';
import ExcelJS from 'exceljs';
import type { GroupView, TxView } from '../data/groups';
import { groupCategory } from '../group-config';
import { balances } from '../splitter';

const TYPE_LABEL = { expense: 'Expense', income: 'Income', transfer: 'Transfer' } as const;
const units = (c: number): number => Math.round(c) / 100;

export interface ExportTable {
  readonly header: string[];
  readonly rows: (string | number)[][];
  readonly balances: (string | number)[][];
}

/** Entries as rows, with one column per person showing how each entry changed their balance. */
export function exportTable(g: GroupView, list: readonly TxView[]): ExportTable {
  const ids = g.members.map((m) => m.id);
  const name = new Map(g.members.map((m) => [m.id as string, m.name]));
  const header = ['Date', 'Type', 'Description', 'Category', 'Paid by', 'For whom', 'Amount', 'Currency', 'Rate', `Amount (${g.currency})`, ...g.members.map((m) => `${m.name} (${g.currency})`), 'Upcoming'];
  const rows = list.map((v) => {
    const t = v.tx;
    const effect = balances(ids, [t]);
    return [
      t.date,
      TYPE_LABEL[t.type],
      t.purpose,
      groupCategory(v.category)?.label ?? '',
      t.paidBy.map((p) => (t.paidBy.length > 1 ? `${name.get(p.memberId)} ${units(p.amount)}` : (name.get(p.memberId) ?? ''))).join(', '),
      v.items?.length ? v.items.map((i) => `${i.name} ${units(i.amount)}: ${i.forWhom.map((f) => name.get(f)).join(' & ')}`).join('; ') : t.split.members.map((s) => name.get(s.memberId) ?? '').join(', '),
      units(t.total),
      t.currency,
      Number(t.rate),
      units(v.groupTotal),
      ...ids.map((id) => units(effect.get(id) ?? 0)),
      v.future ? 'yes' : '',
    ];
  });
  return {
    header,
    rows,
    balances: g.members.map((m) => [m.name, units(g.spent.get(m.id) ?? 0), units(g.balances.get(m.id) ?? 0)]),
  };
}

function csvCell(v: string | number): string {
  if (typeof v === 'number') return String(v);
  // Stop spreadsheet apps from running text that looks like a formula.
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(t: ExportTable): string {
  return '﻿' + [t.header, ...t.rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export async function toXlsx(g: GroupView, t: ExportTable): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SplitSquare';
  const sheet = wb.addWorksheet('Entries', { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.addRow(t.header).font = { bold: true };
  for (const r of t.rows) sheet.addRow(r.map((c) => (typeof c === 'string' && /^[=+\-@]/.test(c) ? `'${c}` : c)));
  sheet.columns.forEach((col, i) => {
    col.width = i === 2 || i === 5 ? 28 : i === 4 ? 18 : 12;
    if (i >= 6 && i !== 7 && i !== 8) col.numFmt = '#,##0.00';
  });
  const sum = wb.addWorksheet('Balances');
  sum.addRow(['Person', `Spent (${g.currency})`, `Balance (${g.currency})`]).font = { bold: true };
  for (const r of t.balances) sum.addRow(r);
  sum.columns.forEach((col, i) => {
    col.width = i === 0 ? 24 : 16;
    if (i > 0) col.numFmt = '#,##0.00';
  });
  sum.addRow([]);
  sum.addRow(['Positive balance: the group owes them. Negative: they owe the group.']);
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}
