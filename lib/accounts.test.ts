import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accountKind, isAccountKind, looksLikeNumber } from './accounts.ts';

test('nicknames may hold the last four digits but not a full number', () => {
  for (const ok of ['Amex Gold', 'Visa •4821', 'Chase 2024', 'Savings', 'HDFC ••1234', 'Cash']) assert.equal(looksLikeNumber(ok), false, ok);
  for (const bad of ['4111 1111 1111 1111', '4111-1111-1111-1111', 'Acct 12345678', 'IBAN DE89 3704 0044', '12.345.678']) assert.equal(looksLikeNumber(bad), true, bad);
});

test('account kinds', () => {
  assert.equal(isAccountKind('credit'), true);
  assert.equal(isAccountKind('crypto'), false);
  assert.equal(accountKind('bank').label, 'Bank account');
});
