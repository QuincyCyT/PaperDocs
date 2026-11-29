import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../auth.js';
import { asyncHandler } from '../http.js';
import { store } from '../store.js';
import type { ActivityEntry, FolderItem } from '../types.js';

const createFolderSchema = z.object({
  id: z.string().trim().min(1).max(100).optional(),
  name: z.string().trim().min(1).max(120),
  department: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).optional().default(''),
});

export const foldersRouter = Router();

foldersRouter.use(requireAuth(() => store.users()));

foldersRouter.post(
  '/',
  asyncHandler((req, res) => {
    const actor = req.authUser!;
    const input = createFolderSchema.parse(req.body);

    if (
      store.data.folders.some((folder) => folder.name.toLowerCase() === input.name.toLowerCase())
    ) {
      res.status(409).json({ error: `A folder named "${input.name}" already exists.` });
      return;
    }

    const folder: FolderItem = {
      id: input.id ?? `fld-${randomUUID()}`,
      name: input.name,
      department: input.department,
      description: input.description.trim() || `Central repository folder for ${input.department}.`,
      createdBy: actor.id,
      createdAt: new Date().toISOString(),
    };
    if (store.data.folders.some((existing) => existing.id === folder.id)) {
      res.status(409).json({ error: 'That folder identifier is already in use.' });
      return;
    }

    let activity!: ActivityEntry;
    store.update((db) => {
      db.folders.push(folder);
      activity = store.addActivity(
        actor,
        'folder_created',
        folder.name,
        `Created central folder under ${folder.department}`
      );
    });

    res.status(201).json({ folder, activity });
  })
);
