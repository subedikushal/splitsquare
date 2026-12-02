export type EntryKind = 'expense' | 'income';

export interface Category {
  readonly id: string;
  readonly label: string;
  readonly icon: string;
}

export const EXPENSE_CATEGORIES: readonly Category[] = [
  { id: 'food', label: 'Food', icon: '🍜' },
  { id: 'groceries', label: 'Groceries', icon: '🛒' },
  { id: 'transport', label: 'Transport', icon: '🚌' },
  { id: 'housing', label: 'Home', icon: '🏠' },
  { id: 'bills', label: 'Bills', icon: '💡' },
  { id: 'shopping', label: 'Shopping', icon: '🛍️' },
  { id: 'fun', label: 'Fun', icon: '🎬' },
  { id: 'health', label: 'Health', icon: '💊' },
  { id: 'travel', label: 'Travel', icon: '✈️' },
  { id: 'education', label: 'Education', icon: '📚' },
  { id: 'gifts', label: 'Gifts', icon: '🎁' },
  { id: 'other', label: 'Other', icon: '•' },
];

export const INCOME_CATEGORIES: readonly Category[] = [
  { id: 'salary', label: 'Salary', icon: '💼' },
  { id: 'business', label: 'Business', icon: '🏪' },
  { id: 'freelance', label: 'Freelance', icon: '🧑‍💻' },
  { id: 'investments', label: 'Investments', icon: '📈' },
  { id: 'gifts', label: 'Gifts', icon: '🎁' },
  { id: 'refunds', label: 'Refunds', icon: '↩️' },
  { id: 'other', label: 'Other', icon: '•' },
];

export const categoriesFor = (kind: EntryKind): readonly Category[] => (kind === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES);

const OTHER: Category = { id: 'other', label: 'Other', icon: '•' };
export function categoryOf(kind: EntryKind, id: string): Category {
  return categoriesFor(kind).find((c) => c.id === id) ?? OTHER;
}
