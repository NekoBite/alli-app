import nodemailer from 'nodemailer';

import { env } from '../config/env.ts';

export type Mail = { to: string; subject: string; text: string };

export interface Mailer {
  sendLoginCode(to: string, code: string): Promise<void>;
  /** Any other message: withdrawal notices, treasury alerts. */
  send(mail: Mail): Promise<void>;
}

const loginCodeMail = (to: string, code: string): Mail => ({
  to,
  subject: `Your ALLI code: ${code}`,
  text: `Your ALLI sign-in code is ${code}\n\nIt expires in ${env.AUTH_CODE_TTL_MINUTES} minutes. If you did not request it, ignore this email.`,
});

/** Development only. env.ts refuses to start production with this selected. */
class ConsoleMailer implements Mailer {
  /** What was "sent", newest last, so tests can read a code or a notice. */
  readonly outbox: Mail[] = [];

  async sendLoginCode(to: string, code: string): Promise<void> {
    this.outbox.push(loginCodeMail(to, code));
    console.log(`\n  [mailer] login code for ${to}: ${code}\n`);
  }

  async send(mail: Mail): Promise<void> {
    this.outbox.push(mail);
    if (env.NODE_ENV !== 'test') console.log(`\n  [mailer] to ${mail.to}: ${mail.subject}\n`);
  }
}

/** SMTP through nodemailer: SMTP_URL is e.g. smtps://user:pass@smtp.example.com:465. */
class SmtpMailer implements Mailer {
  private readonly transport: ReturnType<typeof nodemailer.createTransport>;

  constructor(url: string) {
    this.transport = nodemailer.createTransport(url);
  }

  async sendLoginCode(to: string, code: string): Promise<void> {
    await this.send(loginCodeMail(to, code));
  }

  async send(mail: Mail): Promise<void> {
    await this.transport.sendMail({ from: env.MAIL_FROM, ...mail });
  }
}

function build(): Mailer {
  if (env.MAILER !== 'smtp') return new ConsoleMailer();
  // Fail at boot, not at 3am: a mailer that cannot send locks every member out with no visible error.
  if (!env.SMTP_URL) throw new Error('MAILER=smtp needs SMTP_URL.');
  return new SmtpMailer(env.SMTP_URL);
}

export const mailer: Mailer = build();

/** The console mailer's outbox (tests), or an empty list under SMTP. */
export const outbox = (): Mail[] => (mailer instanceof ConsoleMailer ? mailer.outbox : []);
