import crypto from 'node:crypto';
import type { Db } from '../db/index.js';
import { nowIso } from './utils.js';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;

function scryptKey(password: string, salt: Buffer, keyLength: number, options: crypto.ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keyLength, options, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const key = await scryptKey(password, salt, KEY_LENGTH, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  try {
    const [scheme, n, r, p, saltB64, hashB64] = stored.split('$');
    if (scheme !== 'scrypt' || !n || !r || !p || !saltB64 || !hashB64) return false;
    const salt = Buffer.from(saltB64, 'base64');
    const expected = Buffer.from(hashB64, 'base64');
    const key = await scryptKey(password, salt, expected.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
    });
    return key.length === expected.length && crypto.timingSafeEqual(key, expected);
  } catch {
    return false;
  }
}

export interface SessionRow {
  id: string;
  user_id: number;
  csrf_token: string;
  created_at: string;
  expires_at: string;
  last_seen_at: string;
  ip: string | null;
  user_agent: string | null;
}

export interface SessionUser {
  id: number;
  username: string;
  createdAt: string;
}

export interface CreatedSession {
  token: string;
  csrfToken: string;
  expiresAt: string;
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createSession(
  db: Db,
  userId: number,
  ip: string | null,
  userAgent: string | null,
  days = 30,
): CreatedSession {
  const token = crypto.randomBytes(32).toString('base64url');
  const csrfToken = crypto.randomBytes(32).toString('base64url');
  const now = new Date();
  const expires = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  db.prepare(
    `INSERT INTO sessions (id, user_id, csrf_token, created_at, expires_at, last_seen_at, ip, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    hashToken(token),
    userId,
    csrfToken,
    now.toISOString(),
    expires.toISOString(),
    now.toISOString(),
    ip,
    userAgent,
  );
  return { token, csrfToken, expiresAt: expires.toISOString() };
}

export interface ValidatedSession extends SessionRow {
  username: string;
}

export function validateSession(db: Db, token: string): ValidatedSession | null {
  if (!token || token.length > 200) return null;
  const id = hashToken(token);
  const row = db
    .prepare(`SELECT s.*, u.username FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?`)
    .get(id) as (SessionRow & { username: string }) | undefined;
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
    return null;
  }
  return row;
}

export function deleteSession(db: Db, token: string): void {
  db.prepare('DELETE FROM sessions WHERE id = ?').run(hashToken(token));
}

export function deleteExpiredSessions(db: Db): void {
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(nowIso());
}

export class LoginRateLimiter {
  private readonly attempts = new Map<string, { count: number; firstAt: number; blockedUntil: number }>();

  constructor(
    private readonly windowMs: number,
    private readonly maxAttempts: number,
  ) {}

  private prune(now: number): void {
    if (this.attempts.size < 5000) return;
    for (const [key, entry] of this.attempts) {
      if (entry.blockedUntil < now && now - entry.firstAt > this.windowMs) this.attempts.delete(key);
    }
  }

  check(key: string): { allowed: boolean; retryAfterSeconds: number } {
    const now = Date.now();
    this.prune(now);
    const entry = this.attempts.get(key);
    if (!entry) return { allowed: true, retryAfterSeconds: 0 };
    if (entry.blockedUntil > now) {
      return { allowed: false, retryAfterSeconds: Math.ceil((entry.blockedUntil - now) / 1000) };
    }
    if (now - entry.firstAt > this.windowMs) {
      this.attempts.delete(key);
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }

  fail(key: string): void {
    const now = Date.now();
    const entry = this.attempts.get(key);
    if (!entry || now - entry.firstAt > this.windowMs) {
      this.attempts.set(key, { count: 1, firstAt: now, blockedUntil: 0 });
      return;
    }
    entry.count += 1;
    if (entry.count >= this.maxAttempts) {
      entry.blockedUntil = now + this.windowMs;
      entry.count = 0;
      entry.firstAt = now;
    }
  }

  reset(key: string): void {
    this.attempts.delete(key);
  }
}
