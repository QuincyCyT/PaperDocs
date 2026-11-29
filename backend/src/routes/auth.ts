import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  createSession,
  destroySession,
  extractToken,
  requireAuth,
  verifyPassword,
} from '../auth.js';
import { sanitizeUser } from '../access.js';
import { store } from '../store.js';
import { asyncHandler } from '../http.js';

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(200),
});

export const authRouter = Router();

authRouter.get('/users', (_req, res) => {
  res.json({
    users: store
      .users()
      .filter((user) => user.status === 'Active')
      .map(sanitizeUser),
  });
});

authRouter.post(
  '/login',
  asyncHandler((req, res) => {
    const body = loginSchema.parse(req.body);
    const email = body.email.toLowerCase();
    const rateKey = `${req.ip}:${email}`;

    if (!checkLoginRateLimit(rateKey)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Try again in a minute.' });
      return;
    }

    const user = store.users().find((candidate) => candidate.email.toLowerCase() === email);
    if (!user || !verifyPassword(body.password, user)) {
      res.status(401).json({ error: 'Invalid work email or password.' });
      return;
    }
    if (user.status !== 'Active') {
      res.status(403).json({ error: 'That account is suspended.' });
      return;
    }

    clearLoginRateLimit(rateKey);
    const token = createSession(user.id);
    store.update(() => {
      user.lastActiveAt = new Date().toISOString();
    });
    res.json({ token, user: sanitizeUser(user) });
  })
);

authRouter.get(
  '/me',
  requireAuth(() => store.users()),
  (req, res) => {
    res.json({ user: sanitizeUser(req.authUser!) });
  }
);

authRouter.post(
  '/logout',
  asyncHandler((req, res) => {
    const token = extractToken(req);
    if (token) destroySession(token);
    res.status(204).end();
  })
);

authRouter.post(
  '/switch/:userId',
  requireAuth(() => store.users()),
  asyncHandler((req, res) => {
    if (!config.allowDemoSwitch) {
      res.status(403).json({ error: 'Account switching is disabled on this deployment.' });
      return;
    }
    const target = store.users().find((user) => user.id === req.params.userId);
    if (!target || target.status !== 'Active') {
      res.status(404).json({ error: 'Only active accounts can be switched to.' });
      return;
    }

    if (req.authToken) destroySession(req.authToken);
    const token = createSession(target.id);
    store.update(() => {
      target.lastActiveAt = new Date().toISOString();
    });
    res.json({ token, user: sanitizeUser(target) });
  })
);
