/** Group options shared by server and client. */

export const GROUP_COLORS = [
  { id: 'slate', label: 'Graphite', hex: '#52514e' },
  { id: 'blue', label: 'Blue', hex: '#2a6fc9' },
  { id: 'orange', label: 'Orange', hex: '#eb6834' },
  { id: 'aqua', label: 'Aqua', hex: '#1baf7a' },
  { id: 'yellow', label: 'Yellow', hex: '#eda100' },
  { id: 'magenta', label: 'Pink', hex: '#e87ba4' },
  { id: 'green', label: 'Green', hex: '#008300' },
  { id: 'violet', label: 'Violet', hex: '#6250d6' },
  { id: 'red', label: 'Red', hex: '#e34948' },
] as const;
export type GroupColor = (typeof GROUP_COLORS)[number]['id'];
export const colorHex = (id: string): string => GROUP_COLORS.find((c) => c.id === id)?.hex ?? '#52514e';
/** Black or white, whichever reads better on the group colour (WCAG contrast). */
export function colorInk(id: string): '#0b0b0b' | '#ffffff' {
  const hex = colorHex(id);
  const lin = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const l = 0.2126 * (lin[0] ?? 0) + 0.7152 * (lin[1] ?? 0) + 0.0722 * (lin[2] ?? 0);
  const black = (l + 0.05) / (0.0039 + 0.05);
  const white = 1.05 / (l + 0.05);
  return black > white ? '#0b0b0b' : '#ffffff';
}
export const isGroupColor = (id: string): id is GroupColor => GROUP_COLORS.some((c) => c.id === id);

export const GROUP_CATEGORIES = [
  { id: 'food', label: 'Food', icon: '🍜' },
  { id: 'drinks', label: 'Drinks', icon: '🍹' },
  { id: 'groceries', label: 'Groceries', icon: '🛒' },
  { id: 'accommodation', label: 'Stay', icon: '🏨' },
  { id: 'transport', label: 'Transport', icon: '🚕' },
  { id: 'tickets', label: 'Tickets', icon: '🎟️' },
  { id: 'rent', label: 'Rent & bills', icon: '🏠' },
  { id: 'shopping', label: 'Shopping', icon: '🛍️' },
  { id: 'fun', label: 'Fun', icon: '🎉' },
  { id: 'other', label: 'Other', icon: '•' },
] as const;
export const groupCategory = (id: string | null) => GROUP_CATEGORIES.find((c) => c.id === id) ?? null;

export const PERMISSIONS = [
  { value: 10, label: 'Can view' },
  { value: 20, label: 'Can edit' },
  { value: 30, label: 'Owner' },
] as const;
export const permissionLabel = (p: number): string => PERMISSIONS.find((x) => x.value === p)?.label ?? 'Can edit';

export const TX_TYPES = [
  { id: 'expense', label: 'Expense', sign: '−', hint: 'Someone paid for the group' },
  { id: 'income', label: 'Income', sign: '+', hint: 'Someone received money for the group' },
  { id: 'transfer', label: 'Transfer', sign: '⇄', hint: 'Someone paid someone back' },
] as const;
export type TxType = (typeof TX_TYPES)[number]['id'];
