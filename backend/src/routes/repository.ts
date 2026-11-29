import { Router } from 'express';
import { createSession, destroyAllSessions, requireAuth } from '../auth.js';
import { config } from '../config.js';
import { asyncHandler } from '../http.js';
import { buildSnapshot } from '../snapshot.js';
import { store } from '../store.js';

export const repositoryRouter = Router();

repositoryRouter.get(
  '/',
  requireAuth(() => store.users()),
  (req, res) => {
    res.json(buildSnapshot(req.authUser!));
  }
);

repositoryRouter.post(
  '/reset',
  requireAuth(() => store.users()),
  asyncHandler((_req, res) => {
    if (!config.allowDemoReset) {
      res.status(403).json({ error: 'Resetting the demo repository is disabled.' });
      return;
    }

    destroyAllSessions();
    store.reset();

    const administrator =
      store.users().find((user) => user.role === 'Administrator' && user.status === 'Active') ??
      store.users().find((user) => user.status === 'Active');
    if (!administrator) {
      res.status(500).json({ error: 'The seeded repository has no active users.' });
      return;
    }

    const token = createSession(administrator.id);
    res.json({ token, repository: buildSnapshot(administrator) });
  })
);
