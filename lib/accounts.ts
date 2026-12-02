/** Cards and accounts people pay with. Only a nickname is kept, never a card or account number. */

export const ACCOUNT_KINDS = [
  { id: 'credit', label: 'Credit card', icon: '💳' },
  { id: 'debit', label: 'Debit card', icon: '💳' },
  { id: 'bank', label: 'Bank account', icon: '🏦' },
  { id: 'cash', label: 'Cash', icon: '💵' },
  { id: 'wallet', label: 'Wallet or app', icon: '📱' },
] as const;

export type AccountKind = (typeof ACCOUNT_KINDS)[number]['id'];

export interface Account {
  readonly id: string;
  readonly name: string;
  readonly kind: AccountKind;
}

export const ACCOUNT_NAME_MAX = 30;

export function isAccountKind(value: string): value is AccountKind {
  return ACCOUNT_KINDS.some((k) => k.id === value);
}

export function accountKind(kind: AccountKind): (typeof ACCOUNT_KINDS)[number] {
  return ACCOUNT_KINDS.find((k) => k.id === kind) ?? ACCOUNT_KINDS[0];
}

/**
 * True when a nickname holds what looks like a card or account number: five or more digits,
 * even when split by spaces, dots or dashes. "Visa •4821" is fine; "4111 1111 1111 1111" is not.
 */
export function looksLikeNumber(name: string): boolean {
  return /\d{5,}/.test(name.replace(/(\d)[\s.\-•*]+(?=\d)/g, '$1'));
}

/** Expenses on credit cards are money still to pay; everything else has already left the account. */
export const isCredit = (a: Pick<Account, 'kind'>): boolean => a.kind === 'credit';
