import type { AppConfig } from './config.js';
import type { Db } from './db/index.js';
import type { LoginRateLimiter, ValidatedSession } from './lib/auth.js';
import { validateSession } from './lib/auth.js';
import { nowIso } from './lib/utils.js';

export interface AppContext {
  config: AppConfig;
  db: Db;
  loginLimiter: LoginRateLimiter;
  validateSession: (token: string) => ValidatedSession | null;
  touchSession: (sessionId: string) => void;
}

export function createContext(config: AppConfig, db: Db, loginLimiter: LoginRateLimiter): AppContext {
  return {
    config,
    db,
    loginLimiter,
    validateSession: (token) => validateSession(db, token),
    touchSession: (sessionId) => {
      db.prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?').run(nowIso(), sessionId);
    },
  };
}
