/** Builds the emails the app sends. Pure, so it can be tested without sending anything. */

export interface EmailMessage {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  readonly html: string;
}

const escape = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Normalises an email address for storing and comparing. */
export const normalizeEmail = (s: string): string => s.trim().toLowerCase();

const EMAIL = /^[^\s@<>(),;:"[\]]+@[^\s@<>(),;:"[\]]+\.[^\s@<>(),;:"[\]]{2,}$/;
export const isEmail = (s: string): boolean => s.length <= 254 && EMAIL.test(s);

/**
 * Reads the emails typed or pasted into an invite box, separated by commas, semicolons, spaces or new
 * lines; "Sam <sam@example.com>" works too. Duplicates are dropped. Anything that is not an email is
 * reported, so a typo is never silently skipped.
 */
export function parseEmails(text: string): { emails: string[]; invalid: string[] } {
  const emails: string[] = [];
  const invalid: string[] = [];
  for (const raw of text.split(/[\s,;]+/)) {
    const token = raw.replace(/^[<("']+|[>)"']+$/g, '').trim();
    if (!token) continue;
    const email = normalizeEmail(token);
    if (!isEmail(email)) {
      // Words around an address ("Sam <sam@x.com>") are a name, not a mistake.
      if (!token.includes('@') && /[<(]/.test(text)) continue;
      invalid.push(token.slice(0, 60));
    } else if (!emails.includes(email)) emails.push(email);
  }
  return { emails, invalid };
}

/** A readable stand-in name until the person joins and their own name shows: "sam.lee+x@…" → "Sam Lee". */
export function nameFromEmail(email: string): string {
  const local = (email.split('@')[0] ?? email).split('+')[0] ?? '';
  const words = local
    .split(/[._-]+/)
    .map((w) => w.replace(/\d+$/, ''))
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1));
  return (words.join(' ') || local || email).slice(0, 40);
}

/** `base`, or "base 2", "base 3"… when the name is already taken (case-insensitive). */
export function uniqueName(base: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((n) => n.toLowerCase()));
  if (!used.has(base.toLowerCase())) return base;
  for (let i = 2; ; i++) {
    const name = `${base.slice(0, 36)} ${i}`;
    if (!used.has(name.toLowerCase())) return name;
  }
}

function layout(heading: string, lines: readonly string[], action: { label: string; url: string }, footer: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f6f6f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1a1a18">
<div style="max-width:480px;margin:0 auto;padding:32px 20px">
<p style="margin:0 0 16px;font-size:13px;color:#6c6b66">SplitSquare</p>
<div style="background:#ffffff;border-radius:16px;padding:24px">
<h1 style="margin:0 0 12px;font-size:20px;line-height:1.3">${escape(heading)}</h1>
${lines.map((l) => `<p style="margin:0 0 8px;font-size:15px;line-height:1.5">${escape(l)}</p>`).join('\n')}
<p style="margin:20px 0 0"><a href="${escape(action.url)}" style="display:inline-block;background:#1a1a18;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 20px;border-radius:12px">${escape(action.label)}</a></p>
</div>
<p style="margin:16px 4px 0;font-size:12px;line-height:1.5;color:#6c6b66">${escape(footer)}</p>
</div></body></html>`;
}

function message(to: string, subject: string, heading: string, lines: readonly string[], action: { label: string; url: string }, footer: string): EmailMessage {
  return {
    to,
    subject,
    html: layout(heading, lines, action, footer),
    text: [heading, '', ...lines, '', `${action.label}: ${action.url}`, '', '—', footer].join('\n'),
  };
}

/** "Mina added Dinner (€42.00)" to everyone else in the group. */
export function groupChangeEmail(p: { to: string; group: string; actor: string; summary: string; url: string; joined: boolean }): EmailMessage {
  const line = `${p.actor} ${p.summary}`;
  return message(
    p.to,
    `${p.group}: ${line}`,
    line,
    [`In “${p.group}”.`],
    { label: p.joined ? 'Open the group' : 'Join the group', url: p.url },
    p.joined
      ? `You get this because you are in “${p.group}”. Turn group emails off in Settings.`
      : `You get this because someone added this email to “${p.group}”. If that’s a mistake, ask them to remove it.`,
  );
}

/** Tells someone they were added to a group, with a link to join or open it. */
export function addedToGroupEmail(p: { to: string; group: string; actor: string; url: string; joined: boolean }): EmailMessage {
  return message(
    p.to,
    `${p.actor} invited you to “${p.group}”`,
    `${p.actor} invited you to “${p.group}”`,
    [
      'SplitSquare keeps track of who paid for what in a group and works out the fewest payments to settle up.',
      p.joined
        ? 'Open the app to accept or decline. You’re not in the group until you accept.'
        : 'Sign in with Google using this email, then accept the invite. You’re not in the group until you accept.',
    ],
    { label: 'See the invite', url: p.url },
    `You get this because ${p.actor} invited this email to “${p.group}”. If you don’t want to join, decline it or ignore this email.`,
  );
}

/** A reminder to pay, for someone who has not joined the app. */
export function reminderEmail(p: { to: string; group: string; actor: string; amount: string; url: string }): EmailMessage {
  return message(
    p.to,
    `${p.group}: reminder to pay ${p.amount}`,
    `${p.actor} asks you to pay ${p.amount}`,
    [`For “${p.group}”.`],
    { label: 'See the details', url: p.url },
    `You get this because someone added this email to “${p.group}”.`,
  );
}

/** A test from Settings, so people can check that emails reach them. */
export function testEmail(p: { to: string; url: string }): EmailMessage {
  return message(
    p.to,
    'SplitSquare: test email',
    'Emails are working',
    ['You’ll get an email like this when someone adds, edits or deletes something in your groups.'],
    { label: 'Open SplitSquare', url: p.url },
    'You asked for this test in Settings.',
  );
}
