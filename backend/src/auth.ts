import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { config } from './config.js';
import type { StoredUser } from './types.js';

interface Session {
  userId: string;
  expiresAt: number;
}

const sessions = new Map<string, Session>();
const MAX_ATTEMPTS_WINDOW_MS = 60_000;
const MAX_ATTEMPTS = 10;
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

export function hashPassword(password: string, salt = randomBytes(16).toString('hex')) {
  const hash = scryptSync(password, salt, 64).toString('hex');
  return { passwordSalt: salt, passwordHash: hash };
}

export function verifyPassword(password: string, user: StoredUser): boolean {
  const candidate = scryptSync(password, user.passwordSalt, 64);
  const expected = Buffer.from(user.passwordHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return timingSafeEqual(candidate, expected);
}

export function createSession(userId: string): string {
  pruneSessions();
  const token = randomBytes(32).toString('hex');
  sessions.set(token, {
    userId,
    expiresAt: Date.now() + config.sessionTtlMs,
  });
  return token;
}

export function destroySession(token: string): void {
  sessions.delete(token);
}

export function destroyUserSessions(userId: string): void {
  for (const [token, session] of sessions) {
    if (session.userId === userId) sessions.delete(token);
  }
}

export function destroyAllSessions(): void {
  sessions.clear();
}

export function findSessionUser(token: string, users: StoredUser[]): StoredUser | null {
  const session = sessions.get(token);
  if (!session) return null;
  if (session.expiresAt <= Date.now()) {
    sessions.delete(token);
    return null;
  }
  const user = users.find((candidate) => candidate.id === session.userId);
  if (!user || user.status !== 'Active') {
    sessions.delete(token);
    return null;
  }
  return user;
}

export function extractToken(req: Request): string | null {
  const header = req.header('authorization');
  if (header?.toLowerCase().startsWith('bearer ')) {
    return header.slice(7).trim() || null;
  }
  const queryToken = req.query.token;
  return typeof queryToken === 'string' && queryToken.trim() ? queryToken.trim() : null;
}

export function checkLoginRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(key, { count: 1, resetAt: now + MAX_ATTEMPTS_WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_ATTEMPTS) return false;
  entry.count += 1;
  return true;
}

export function clearLoginRateLimit(key: string): void {
  loginAttempts.delete(key);
}

function pruneSessions(): void {
  const now = Date.now();
  for (const [token, session] of sessions) {
    if (session.expiresAt <= now) sessions.delete(token);
  }
}

export function requireAuth(usersProvider: () => StoredUser[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const token = extractToken(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const user = findSessionUser(token, usersProvider());
    if (!user) {
      res.status(401).json({ error: 'Your session is invalid or has expired.' });
      return;
    }
    req.authUser = user;
    req.authToken = token;
    next();
  };
}

declare global {
  namespace Express {
    interface Request {
      authUser?: StoredUser;
      authToken?: string;
    }
  }
}
