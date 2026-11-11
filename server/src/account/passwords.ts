import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

import { pool, transaction } from '../db/pool.ts';
import { ApiError } from '../lib/errors.ts';
import { hashSecret } from '../auth/tokens.ts';
import { issueSession, requestLoginCode, type Session } from '../auth/service.ts';

/**
 * Member passwords, ported from the live back end (ALLIAPP-Current, lib/password.js and
 * services/auth.js). The emailed code still proves the mailbox (sign-up, "forgot password"); the
 * password is how members sign in afterwards. Staff never have one: they sign in by code only.
 */

// OWASP's scrypt guidance: N=2^15, r=8, p=3 (32 MiB). Stored with each hash, so raising it later
// locks nobody out.
const COST = { N: 2 ** 15, r: 8, p: 3 };
const KEYLEN = 32;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;
/** Consecutive wrong passwords before the account pauses, and for how long. The emailed code still works. */
const PASSWORD_MAX_FAILURES = 10;
const PASSWORD_LOCK_MINUTES = 15;
/** How recent an emailed code must be to replace a password that already exists. */
export const RESET_WINDOW_MINUTES = 15;

function derive(password: string, salt: Buffer, cost: { N: number; r: number; p: number }): Promise<Buffer> {
  const options: ScryptOptions = { N: cost.N, r: cost.r, p: cost.p, maxmem: 256 * cost.N * cost.r };
  return new Promise((resolve, reject) =>
    scrypt(password.normalize('NFKC'), salt, KEYLEN, options, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, COST);
  return ['scrypt', COST.N, COST.r, COST.p, salt.toString('base64url'), key.toString('base64url')].join('$');
}

export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  const [scheme, N, r, p, salt, hash] = String(stored ?? '').split('$');
  if (scheme !== 'scrypt' || !hash || !salt) return false;
  const expected = Buffer.from(hash, 'base64url');
  const key = await derive(password, Buffer.from(salt, 'base64url'), { N: Number(N), r: Number(r), p: Number(p) });
  return key.length === expected.length && timingSafeEqual(key, expected);
}

let dummy: Promise<string> | undefined;
/** Spends the same time as a real check, so an unknown email is not faster to refuse than a wrong password. */
async function verifyAgainstNothing(password: string): Promise<false> {
  dummy ??= hashPassword(randomBytes(12).toString('hex'));
  await verifyPassword(password, await dummy);
  return false;
}

/** Length is what matters (NIST 800-63B): no composition rules. Null when fine, otherwise why not. */
export function passwordProblem(password: unknown, email?: string | null): string | null {
  if (typeof password !== 'string') return 'Enter a password';
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters`;
  if (password.length > PASSWORD_MAX) return `Use at most ${PASSWORD_MAX} characters`;
  if (email && password.toLowerCase() === email.toLowerCase()) return 'Your password cannot be your email address';
  return null;
}

const authFailed = () => new ApiError(401, 'invalid_credentials', 'Incorrect email or password');

type LoginRow = {
  id: string;
  admin_role: string | null;
  password_hash: string | null;
  pw_locked_until: Date | null;
  disabled_at: Date | null;
};

/**
 * Signs a member in with email and password.
 *
 * An account made before passwords existed has none: it is emailed a code instead and nothing is
 * signed in, so a password can never be set by someone who only knows the address. The same refusal
 * is given for an unknown email, a staff account and a wrong password.
 */
export async function passwordLogin(
  rawEmail: string,
  password: string,
  userAgent?: string,
): Promise<Session | { needsPassword: true }> {
  const email = rawEmail.trim().toLowerCase();
  const { rows } = await pool.query<LoginRow>(
    'SELECT id, admin_role, password_hash, pw_locked_until, disabled_at FROM users WHERE lower(email) = $1',
    [email],
  );
  const user = rows[0];
  const member = !!user && user.admin_role === null;
  if (user && member && !user.password_hash && !user.disabled_at) {
    await requestLoginCode(email);
    return { needsPassword: true };
  }
  if (!user || !member || !password || password.length > PASSWORD_MAX || !user.password_hash) {
    await verifyAgainstNothing(String(password ?? ''));
    throw authFailed();
  }
  if (user.pw_locked_until && user.pw_locked_until.getTime() > Date.now()) {
    throw new ApiError(429, 'password_locked', 'Too many incorrect passwords. Wait a few minutes, or use "Forgot password".');
  }
  if (!(await verifyPassword(password, user.password_hash))) {
    await pool.query(
      `UPDATE users SET
         pw_locked_until = CASE WHEN pw_failed_count + 1 >= $2 THEN now() + ($3 || ' minutes')::interval ELSE pw_locked_until END,
         pw_failed_count = CASE WHEN pw_failed_count + 1 >= $2 THEN 0 ELSE pw_failed_count + 1 END
       WHERE id = $1`,
      [user.id, PASSWORD_MAX_FAILURES, String(PASSWORD_LOCK_MINUTES)],
    );
    throw authFailed();
  }
  if (user.disabled_at) throw ApiError.forbidden('account_disabled', 'This account is suspended. Contact support.');

  return transaction(async (db) => {
    await db.query('UPDATE users SET pw_failed_count = 0, pw_locked_until = NULL WHERE id = $1', [user.id]);
    return issueSession(db, user.id, userAgent);
  });
}

/**
 * Sets or replaces a member's password.
 *  - First password: any session will do (a member with none can only have signed in by code).
 *  - Replacing one: the session must come from an emailed code in the last few minutes ("forgot
 *    password"), so a stolen session token cannot lock the owner out. Every other session is ended.
 */
export async function setPassword(userId: string, sessionToken: string, password: unknown): Promise<void> {
  const { rows } = await pool.query<{ email: string | null; admin_role: string | null; password_hash: string | null }>(
    'SELECT email, admin_role, password_hash FROM users WHERE id = $1',
    [userId],
  );
  const user = rows[0];
  if (!user) throw ApiError.unauthorized();
  if (user.admin_role !== null) throw ApiError.forbidden('staff_no_password', 'Staff sign in with an emailed code.');
  if (!user.email) throw ApiError.badRequest('no_email', 'Add an email address before choosing a password.');
  const problem = passwordProblem(password, user.email);
  if (problem) throw ApiError.badRequest('weak_password', problem);

  if (user.password_hash) {
    const { rows: s } = await pool.query<{ otp_at: Date | null }>('SELECT otp_at FROM sessions WHERE token_hash = $1', [
      hashSecret(sessionToken),
    ]);
    const otpAt = s[0]?.otp_at;
    if (!otpAt || Date.now() - otpAt.getTime() > RESET_WINDOW_MINUTES * 60_000) {
      throw ApiError.forbidden('recent_code_required', 'To change your password, sign out and request a new code first.');
    }
  }
  const hash = await hashPassword(password as string);
  await transaction(async (db) => {
    await db.query('UPDATE users SET password_hash = $2, pw_failed_count = 0, pw_locked_until = NULL WHERE id = $1', [userId, hash]);
    await db.query(
      'UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND token_hash <> $2 AND revoked_at IS NULL',
      [userId, hashSecret(sessionToken)],
    );
  });
}
