import 'server-only';
import { createTransport } from 'nodemailer';
import type { EmailMessage } from './email-content';

export type SendResult = { readonly status: 'sent' } | { readonly status: 'off' } | { readonly status: 'failed'; readonly reason: string };

const APP_NAME = 'SplitSquare';

/**
 * Sends emails, one per recipient so addresses stay private. Never throws: email is best effort and
 * must not break the action that sent it.
 *
 * - Gmail, when GMAIL_USER and GMAIL_APP_PASSWORD are set: mail comes from that Gmail address and
 *   reaches anyone. A personal Gmail account can send about 500 emails a day.
 * - Otherwise Resend, when RESEND_API_KEY is set. Without a domain of its own that uses Resend's test
 *   sender, which only delivers to the email the Resend account was created with.
 * - Otherwise nothing is sent.
 */
export async function sendEmails(messages: readonly EmailMessage[]): Promise<SendResult> {
  if (messages.length === 0) return { status: 'sent' };
  const gmailUser = process.env['GMAIL_USER']?.trim();
  const gmailPass = process.env['GMAIL_APP_PASSWORD']?.replace(/\s+/g, '');
  if (gmailUser && gmailPass) return sendWithGmail(messages, gmailUser, gmailPass);
  const key = process.env['RESEND_API_KEY'];
  if (key) return sendWithResend(messages, key);
  console.info(`[email] No email service is set up; skipped ${messages.length} email(s).`);
  return { status: 'off' };
}

async function sendWithGmail(messages: readonly EmailMessage[], user: string, pass: string): Promise<SendResult> {
  const transport = createTransport({ service: 'gmail', auth: { user, pass }, pool: true, maxConnections: 3 });
  const from = { name: APP_NAME, address: user };
  try {
    const results = await Promise.allSettled(messages.map((m) => transport.sendMail({ from, to: m.to, subject: m.subject, html: m.html, text: m.text })));
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    if (failed.length === 0) return { status: 'sent' };
    for (const f of failed) console.error('[email] Gmail could not send', f.reason);
    return { status: 'failed', reason: gmailReason(failed[0]?.reason) };
  } finally {
    transport.close();
  }
}

/** A short, safe explanation of a Gmail failure for the person who pressed the button. */
function gmailReason(error: unknown): string {
  const code = (error as { responseCode?: number; code?: string } | undefined) ?? {};
  if (code.code === 'EAUTH' || code.responseCode === 535) return 'Gmail did not accept the sign-in. Check GMAIL_USER and the app password.';
  if (code.responseCode === 550 || code.responseCode === 421) return 'Gmail refused to send right now, possibly the daily limit. Try again later.';
  return 'Gmail could not send the email.';
}

async function sendWithResend(messages: readonly EmailMessage[], key: string): Promise<SendResult> {
  const from = process.env['EMAIL_FROM'] ?? `${APP_NAME} <onboarding@resend.dev>`;
  let failure: string | null = null;
  for (let i = 0; i < messages.length; i += 100) {
    const batch = messages.slice(i, i + 100).map((m) => ({ from, to: [m.to], subject: m.subject, html: m.html, text: m.text }));
    try {
      const res = await fetch('https://api.resend.com/emails/batch', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(batch),
      });
      if (!res.ok) {
        const body = (await res.text()).slice(0, 300);
        console.error(`[email] Resend answered ${res.status}: ${body}`);
        failure = (JSON.parse(body.startsWith('{') ? body : '{}') as { message?: string }).message ?? `Resend answered ${res.status}.`;
      }
    } catch (e) {
      console.error('[email] could not reach Resend', e);
      failure = 'Could not reach Resend.';
    }
  }
  return failure ? { status: 'failed', reason: failure } : { status: 'sent' };
}
