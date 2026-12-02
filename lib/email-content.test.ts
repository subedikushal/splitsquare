import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupChangeEmail, isEmail, nameFromEmail, parseEmails, uniqueName } from './email-content.ts';

test('reads emails typed or pasted in any common form', () => {
  const r = parseEmails('sam@example.com, Priya Shah <Priya@Example.com>\n\ntom@mail.co.uk; zoe@x.io sam@example.com');
  assert.deepEqual(r, { emails: ['sam@example.com', 'priya@example.com', 'tom@mail.co.uk', 'zoe@x.io'], invalid: [] });
});

test('anything that is not an email is reported', () => {
  assert.deepEqual(parseEmails('sam@example.com arjun sam@example').invalid, ['arjun', 'sam@example']);
});

test('names from emails, and keeping names unique', () => {
  assert.equal(nameFromEmail('sam.lee+trip@example.com'), 'Sam Lee');
  assert.equal(nameFromEmail('priya_shah92@x.io'), 'Priya Shah');
  assert.equal(nameFromEmail('42@x.io'), '42');
  assert.equal(uniqueName('Sam', ['sam', 'Sam 2']), 'Sam 3');
  assert.equal(uniqueName('Tom', ['Sam']), 'Tom');
});

test('email checks', () => {
  for (const ok of ['a@b.co', 'first.last+tag@sub.example.org']) assert.ok(isEmail(ok), ok);
  for (const bad of ['', 'a@b', 'a b@c.com', '@b.com', 'a@.com', 'a@b.c']) assert.ok(!isEmail(bad), bad);
});

test('names and summaries are escaped in the HTML', () => {
  const m = groupChangeEmail({ to: 'a@b.co', group: '<b>Flat</b>', actor: 'Sam', summary: 'added "Pizza & beer"', url: 'https://x.test/g', joined: true });
  assert.ok(!m.html.includes('<b>Flat</b>'));
  assert.ok(m.html.includes('&lt;b&gt;Flat&lt;/b&gt;'));
  assert.ok(m.html.includes('Pizza &amp; beer'));
  assert.ok(m.text.includes('Open the group: https://x.test/g'));
  assert.equal(m.subject, '<b>Flat</b>: Sam added "Pizza & beer"');
});
