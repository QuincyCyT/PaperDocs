import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { sanitizeUser } from '../access.js';
import { destroyUserSessions, hashPassword, requireAuth } from '../auth.js';
import { config } from '../config.js';
import { asyncHandler } from '../http.js';
import { store } from '../store.js';
import type { ActivityEntry, UserAccount, UserRole } from '../types.js';

const roleSchema = z.enum(['Administrator', 'Department Lead', 'Staff']);
const createUserSchema = z.object({
  id: z.string().trim().min(1).max(100).optional(),
  fullName: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(254),
  department: z.string().trim().min(1).max(120),
  role: roleSchema,
  workstationId: z.string().trim().min(1).max(40),
});

const updateUserSchema = z
  .object({
    role: roleSchema.optional(),
    status: z.enum(['Active', 'Suspended']).optional(),
  })
  .refine((value) => value.role !== undefined || value.status !== undefined, {
    message: 'Provide a role or status to update.',
  });

function activeAdministrators(): UserAccount[] {
  return store.users().filter((user) => user.role === 'Administrator' && user.status === 'Active');
}

export const usersRouter = Router();

usersRouter.use(requireAuth(() => store.users()));

usersRouter.post(
  '/',
  asyncHandler((req, res) => {
    const actor = req.authUser!;
    if (actor.role !== 'Administrator') {
      res.status(403).json({ error: 'Only Records Administrators can authorize new accounts.' });
      return;
    }

    const input = createUserSchema.parse(req.body);
    const email = input.email.toLowerCase();
    const workstationId = input.workstationId.toUpperCase();
    const existingUsers = store.users();

    if (existingUsers.some((user) => user.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'An account with that work email already exists.' });
      return;
    }
    if (existingUsers.some((user) => user.workstationId.toUpperCase() === workstationId)) {
      res
        .status(409)
        .json({ error: 'That workstation ID is already assigned to another account.' });
      return;
    }
    const initials =
      input.fullName
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('') || 'US';

    const newUser = {
      id: input.id ?? `usr-${randomUUID()}`,
      fullName: input.fullName,
      email,
      department: input.department,
      role: input.role,
      workstationId,
      initials,
      status: 'Active' as const,
      lastActiveAt: new Date().toISOString(),
      ...hashPassword(config.demoPassword),
    };

    if (existingUsers.some((user) => user.id === newUser.id)) {
      res.status(409).json({ error: 'That account identifier is already in use.' });
      return;
    }

    let activity!: ActivityEntry;
    store.update((db) => {
      db.users.push(newUser);
      activity = store.addActivity(
        actor,
        'user_updated',
        newUser.fullName,
        `Authorized new ${newUser.role} account on workstation ${newUser.workstationId}`
      );
    });

    res.status(201).json({ user: sanitizeUser(newUser), activity });
  })
);

usersRouter.patch(
  '/:userId',
  asyncHandler((req, res) => {
    const actor = req.authUser!;
    if (actor.role !== 'Administrator') {
      res.status(403).json({ error: 'Only Records Administrators can change account settings.' });
      return;
    }

    const input = updateUserSchema.parse(req.body);
    const target = store.users().find((user) => user.id === req.params.userId);
    if (!target) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (target.id === actor.id) {
      res
        .status(400)
        .json({ error: 'You cannot change your own role or suspend your own session.' });
      return;
    }

    const admins = activeAdministrators();
    if (target.role === 'Administrator' && target.status === 'Active') {
      const removingAdmin =
        input.status === 'Suspended' ||
        (input.role !== undefined && input.role !== 'Administrator');
      if (removingAdmin && admins.length <= 1) {
        res.status(400).json({ error: 'At least one active Administrator must remain.' });
        return;
      }
    }

    let activity!: ActivityEntry;
    store.update(() => {
      if (input.role !== undefined) {
        target.role = input.role as UserRole;
        activity = store.addActivity(
          actor,
          'user_updated',
          target.fullName,
          `Updated role to ${target.role}`
        );
      }
      if (input.status !== undefined) {
        target.status = input.status;
        if (input.status === 'Suspended') destroyUserSessions(target.id);
        activity = store.addActivity(
          actor,
          'user_updated',
          target.fullName,
          `Changed account authorization status to ${target.status}`
        );
      }
    });

    res.json({ user: sanitizeUser(target), activity });
  })
);
