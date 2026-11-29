import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  buildStoragePath,
  canUserAccessDocument,
  canUserManageDocument,
  detectFileCategory,
  formatBytes,
  formatDateTime,
  getExtension,
} from '../access.js';
import { requireAuth } from '../auth.js';
import { config } from '../config.js';
import { asyncHandler } from '../http.js';
import { store } from '../store.js';
import type {
  AccessScope,
  ActivityEntry,
  DocumentRecord,
  DocumentPreviewSection,
  ShareGrant,
  SharePermission,
} from '../types.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadBytes, files: config.maxUploadFiles },
});

const uploadItemSchema = z.object({
  title: z.string().trim().min(1).max(200),
  fileName: z.string().trim().min(1).max(255),
  sizeBytes: z.number().finite().nonnegative(),
  mimeType: z.string().trim().max(200).optional().default('application/octet-stream'),
  rawTextContent: z.string().max(12000).optional(),
});

const accessSchema = z.object({
  accessScope: z.enum(['organization', 'department', 'restricted']),
  grants: z
    .array(
      z.object({
        userId: z.string().trim().min(1),
        permission: z.enum(['view', 'organize']),
      })
    )
    .max(200),
});

const organizeSchema = z.object({
  title: z.string().trim().min(1).max(200),
  folderId: z.string().trim().min(1),
  tags: z.array(z.string().trim().min(1).max(50)).max(20),
  description: z.string().trim().max(2000),
});

const starSchema = z.object({ starred: z.boolean() }).optional();
const bulkMoveSchema = z.object({
  docIds: z.array(z.string().trim().min(1)).min(1).max(500),
  folderId: z.string().trim().min(1),
});
const bulkTrashSchema = z.object({
  docIds: z.array(z.string().trim().min(1)).min(1).max(500),
  restore: z.boolean(),
});
const bulkDeleteSchema = z.object({
  docIds: z.array(z.string().trim().min(1)).min(1).max(500),
});
function uniqueStrings(values: string[]): string[] {
  return [...new Set(values)];
}

function getScopeLabel(scope: AccessScope): string {
  switch (scope) {
    case 'organization':
      return 'Organization';
    case 'department':
      return 'Department';
    case 'restricted':
      return 'Restricted';
  }
}

function disallow(res: import('express').Response, status: number, error: string): void {
  res.status(status).json({ error });
}

function findAccessibleDocument(
  req: import('express').Request,
  res: import('express').Response
): DocumentRecord | null {
  const doc = store.data.documents.find((candidate) => candidate.id === req.params.id);
  if (!doc || !canUserAccessDocument(doc, req.authUser!)) {
    res.status(404).json({ error: 'Document not found or not accessible.' });
    return null;
  }
  return doc;
}

function findManageableDocument(
  req: import('express').Request,
  res: import('express').Response
): DocumentRecord | null {
  const doc = store.data.documents.find((candidate) => candidate.id === req.params.id);
  if (!doc || !canUserAccessDocument(doc, req.authUser!)) {
    res.status(404).json({ error: 'Document not found or not accessible.' });
    return null;
  }
  if (!canUserManageDocument(doc, req.authUser!)) {
    res.status(403).json({ error: 'Your account does not allow changing this record.' });
    return null;
  }
  return doc;
}

function needsTrashed(doc: DocumentRecord, res: import('express').Response): boolean {
  if (!doc.isTrashed) {
    res.status(409).json({ error: 'Move the record to Trash before deleting it permanently.' });
    return false;
  }
  return true;
}

function safeDisposition(fileName: string, download: boolean): string {
  const fallback = fileName.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  const encoded = encodeURIComponent(fileName).replace(
    /['()]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `${download ? 'attachment' : 'inline'}; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

function recordSummary(doc: DocumentRecord, ownerName: string): string {
  const lines: string[] = [
    'PAPERLESSLINK CENTRAL DOCUMENT REPOSITORY - RETRIEVED COPY',
    '================================================================',
    `Record ID:        ${doc.recordId}`,
    `Document Title:   ${doc.title}`,
    `File Name:        ${doc.fileName}`,
    `Department:       ${doc.department}`,
    `Owner / Uploader: ${ownerName}`,
    `Access Scope:     ${getScopeLabel(doc.accessScope)}`,
    `Stored Location:  ${doc.storagePath}`,
    `Integrity Hash:   ${doc.checksum}`,
    `Last Updated:     ${formatDateTime(doc.updatedAt)}`,
    '----------------------------------------------------------------',
    '',
    'Summary:',
    doc.description,
    '',
  ];

  if (doc.rawTextContent) {
    lines.push(doc.rawTextContent);
  } else if (doc.previewSections && doc.previewSections.length > 0) {
    for (const section of doc.previewSections) {
      lines.push(section.heading.toUpperCase());
      lines.push(section.body);
      lines.push('');
    }
  }
  return lines.join('\n');
}

function removeStoredFile(doc: DocumentRecord): void {
  if (!doc.hasStoredFile) return;
  try {
    fs.rmSync(store.filePathFor(doc.id, doc.fileName), { force: true });
  } catch {
    // Metadata removal still proceeds if the binary is already gone.
  }
}

export const documentsRouter = Router();

documentsRouter.use(requireAuth(() => store.users()));

documentsRouter.get(
  '/:id/file',
  asyncHandler((req, res) => {
    const doc = findAccessibleDocument(req, res);
    if (!doc) return;

    const download = req.query.download === '1' || req.query.download === 'true';
    const storedPath = store.filePathFor(doc.id, doc.fileName);
    if (doc.hasStoredFile && fs.existsSync(storedPath)) {
      res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
      res.setHeader('Content-Disposition', safeDisposition(doc.fileName, download));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.sendFile(storedPath);
      return;
    }

    const owner = store.users().find((user) => user.id === doc.ownerId);
    const body = recordSummary(doc, owner?.fullName ?? 'Authorized Staff');
    const summaryName = doc.fileName.includes('.')
      ? `${doc.fileName.replace(/\.[^.]+$/, '')}_record.txt`
      : `${doc.fileName}_record.txt`;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', safeDisposition(summaryName, download));
    res.send(body);
  })
);

documentsRouter.post(
  '/',
  upload.array('files', config.maxUploadFiles),
  asyncHandler((req, res) => {
    const actor = req.authUser!;
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];

    const itemsRaw = req.body.items;
    const tagsRaw = req.body.tags;
    let items: z.infer<typeof uploadItemSchema>[];
    let tags: string[];

    try {
      items = z
        .array(uploadItemSchema)
        .min(1)
        .max(config.maxUploadFiles)
        .parse(typeof itemsRaw === 'string' ? JSON.parse(itemsRaw) : itemsRaw);
      tags = z
        .array(z.string().trim().min(1).max(50))
        .max(20)
        .parse(typeof tagsRaw === 'string' ? JSON.parse(tagsRaw) : (tagsRaw ?? []));
    } catch (error) {
      if (error instanceof SyntaxError) {
        disallow(res, 400, 'Invalid upload metadata.');
        return;
      }
      throw error;
    }

    const folder = store.data.folders.find((candidate) => candidate.id === req.body.folderId);
    if (!folder) {
      disallow(res, 400, 'Destination folder does not exist.');
      return;
    }
    if (files.length > 0 && files.length !== items.length) {
      disallow(res, 400, 'File count does not match the uploaded metadata.');
      return;
    }
    if (files.length === 0 && items.length > 1) {
      disallow(res, 400, 'Metadata-only uploads are supported one record at a time.');
      return;
    }

    const accessScope = z
      .enum(['organization', 'department', 'restricted'])
      .parse(req.body.accessScope);
    const description = z
      .string()
      .trim()
      .max(2000)
      .parse(req.body.description ?? '');
    const now = new Date().toISOString();
    const recordIds: string[] = [];
    if (items.length > 0) {
      const prefix = `DOC-${new Date().getFullYear()}-`;
      let highest = 0;
      for (const doc of store.data.documents) {
        if (!doc.recordId.startsWith(prefix)) continue;
        const sequence = Number.parseInt(doc.recordId.slice(prefix.length), 10);
        if (Number.isFinite(sequence) && sequence > highest) highest = sequence;
      }
      for (let index = 0; index < items.length; index += 1) {
        recordIds.push(`${prefix}${String(highest + index + 1).padStart(4, '0')}`);
      }
    }

    const created: DocumentRecord[] = [];
    const createdActivities: ActivityEntry[] = [];
    const writtenFiles: string[] = [];

    try {
      for (const [index, item] of items.entries()) {
        const file = files[index];
        const docId = `doc-${randomUUID()}`;
        const recordId = recordIds[index]!;
        const requestedName = file?.originalname || item.fileName;
        const fileName = path.basename(requestedName).trim() || 'document';
        const sizeBytes = file?.size ?? item.sizeBytes;
        const mimeType = file?.mimetype || item.mimeType || 'application/octet-stream';
        const extension = getExtension(fileName);
        const storedPath = store.filePathFor(docId, fileName);
        let checksum: string;
        let hasStoredFile = false;

        if (file) {
          fs.mkdirSync(store.uploadsDir, { recursive: true });
          fs.writeFileSync(storedPath, file.buffer);
          writtenFiles.push(storedPath);
          checksum = `sha256:${createHash('sha256').update(file.buffer).digest('hex')}`;
          hasStoredFile = true;
        } else {
          checksum = `sha256:${createHash('sha256')
            .update(`${recordId}-${fileName}-${sizeBytes}`)
            .digest('hex')
            .slice(0, 16)}`;
        }

        let previewSections: DocumentPreviewSection[] | undefined;
        if (!hasStoredFile && !item.rawTextContent) {
          previewSections = [
            {
              heading: 'Central Repository Record',
              body:
                description ||
                `Digital file "${fileName}" stored centrally in ${folder.name} by ${actor.fullName} (${actor.workstationId}).`,
            },
          ];
        }

        const doc: DocumentRecord = {
          id: docId,
          recordId,
          title: item.title,
          fileName,
          extension,
          fileCategory: detectFileCategory(fileName, mimeType),
          mimeType,
          sizeBytes,
          folderId: folder.id,
          department: folder.department,
          ownerId: actor.id,
          workstationOrigin: actor.workstationId,
          accessScope,
          sharedWith: [],
          tags: uniqueStrings(tags),
          description: description || `Uploaded from ${actor.workstationId} into ${folder.name}.`,
          uploadedAt: now,
          updatedAt: now,
          retrievalCount: 0,
          starredBy: [],
          isTrashed: false,
          checksum,
          storagePath: buildStoragePath(folder.name, fileName, recordId),
          hasStoredFile,
          ...(item.rawTextContent ? { rawTextContent: item.rawTextContent } : {}),
          ...(previewSections ? { previewSections } : {}),
        };

        created.push(doc);
        createdActivities.push(
          store.addActivity(
            actor,
            'uploaded',
            doc.title,
            `Stored ${formatBytes(doc.sizeBytes)} ${doc.extension} into ${folder.name}`,
            doc.recordId
          )
        );
      }

      store.update((db) => {
        db.documents.unshift(...created);
      });
    } catch (error) {
      for (const written of writtenFiles) {
        fs.rmSync(written, { force: true });
      }
      throw error;
    }

    res.status(201).json({ documents: created, activities: createdActivities });
  })
);

documentsRouter.patch(
  '/:id/access',
  asyncHandler((req, res) => {
    const doc = findManageableDocument(req, res);
    if (!doc) return;

    const input = accessSchema.parse(req.body);
    const knownUsers = new Set(
      store
        .users()
        .filter((user) => user.status === 'Active')
        .map((user) => user.id)
    );
    for (const grant of input.grants) {
      if (!knownUsers.has(grant.userId)) {
        disallow(res, 400, `Unknown or inactive user: ${grant.userId}`);
        return;
      }
    }

    const grantedAt = new Date().toISOString();
    const grants: ShareGrant[] = input.grants.map((grant) => ({
      userId: grant.userId,
      permission: grant.permission as SharePermission,
      grantedAt,
      grantedBy: req.authUser!.id,
    }));
    let activity!: ActivityEntry;

    store.update(() => {
      doc.accessScope = input.accessScope;
      doc.sharedWith = grants;
      doc.updatedAt = new Date().toISOString();
      activity = store.addActivity(
        req.authUser!,
        'shared',
        doc.title,
        `Updated access policy to ${getScopeLabel(doc.accessScope)} (${grants.length} direct ${
          grants.length === 1 ? 'grant' : 'grants'
        })`,
        doc.recordId
      );
    });

    res.json({ document: doc, activity });
  })
);

documentsRouter.patch(
  '/:id/organize',
  asyncHandler((req, res) => {
    const doc = findManageableDocument(req, res);
    if (!doc) return;

    const input = organizeSchema.parse(req.body);
    const folder = store.data.folders.find((candidate) => candidate.id === input.folderId);
    if (!folder) {
      disallow(res, 400, 'Destination folder does not exist.');
      return;
    }

    let activity!: ActivityEntry;
    store.update(() => {
      doc.title = input.title;
      doc.folderId = folder.id;
      doc.department = folder.department;
      doc.tags = uniqueStrings(input.tags);
      doc.description = input.description;
      doc.storagePath = buildStoragePath(folder.name, doc.fileName, doc.recordId);
      doc.updatedAt = new Date().toISOString();
      activity = store.addActivity(
        req.authUser!,
        'organized',
        doc.title,
        `Filed in ${folder.name} with ${doc.tags.length} search keywords`,
        doc.recordId
      );
    });

    res.json({ document: doc, activity });
  })
);

documentsRouter.post(
  '/bulk-move',
  asyncHandler((req, res) => {
    const input = bulkMoveSchema.parse(req.body);
    const folder = store.data.folders.find((candidate) => candidate.id === input.folderId);
    if (!folder) {
      disallow(res, 400, 'Destination folder does not exist.');
      return;
    }

    const movable = store.data.documents.filter(
      (doc) =>
        input.docIds.includes(doc.id) &&
        canUserAccessDocument(doc, req.authUser!) &&
        canUserManageDocument(doc, req.authUser!)
    );
    if (movable.length === 0) {
      disallow(
        res,
        403,
        'None of the selected records can be moved with your current permissions.'
      );
      return;
    }

    let activity!: ActivityEntry;
    const now = new Date().toISOString();
    store.update(() => {
      for (const doc of movable) {
        doc.folderId = folder.id;
        doc.department = folder.department;
        doc.storagePath = buildStoragePath(folder.name, doc.fileName, doc.recordId);
        doc.updatedAt = now;
      }
      activity = store.addActivity(
        req.authUser!,
        'organized',
        `${movable.length} documents`,
        `Moved ${movable.length} selected records to ${folder.name}`
      );
    });

    res.json({ count: movable.length, documents: movable, activity });
  })
);

documentsRouter.post(
  '/:id/star',
  asyncHandler((req, res) => {
    const doc = findAccessibleDocument(req, res);
    if (!doc) return;
    starSchema.parse(req.body);

    const userId = req.authUser!.id;
    const isStarred = doc.starredBy.includes(userId);
    let activity!: ActivityEntry;
    store.update(() => {
      doc.starredBy = isStarred
        ? doc.starredBy.filter((id) => id !== userId)
        : [...doc.starredBy, userId];
      activity = store.addActivity(
        req.authUser!,
        isStarred ? 'unstarred' : 'starred',
        doc.title,
        isStarred ? 'Removed record bookmark' : 'Bookmarked record for quick retrieval',
        doc.recordId
      );
    });

    res.json({ document: doc, starred: !isStarred, activity });
  })
);

documentsRouter.post(
  '/:id/trash',
  asyncHandler((req, res) => {
    const doc = findManageableDocument(req, res);
    if (!doc) return;
    if (doc.isTrashed) {
      disallow(res, 409, 'That record is already in Trash.');
      return;
    }

    let activity!: ActivityEntry;
    store.update(() => {
      doc.isTrashed = true;
      doc.trashedAt = new Date().toISOString();
      activity = store.addActivity(
        req.authUser!,
        'trashed',
        doc.title,
        'Moved record to Trash',
        doc.recordId
      );
    });
    res.json({ document: doc, activity });
  })
);

documentsRouter.post(
  '/:id/restore',
  asyncHandler((req, res) => {
    const doc = findManageableDocument(req, res);
    if (!doc) return;
    if (!doc.isTrashed) {
      disallow(res, 409, 'That record is not in Trash.');
      return;
    }

    let activity!: ActivityEntry;
    store.update(() => {
      doc.isTrashed = false;
      delete doc.trashedAt;
      activity = store.addActivity(
        req.authUser!,
        'restored',
        doc.title,
        'Restored record from Trash to repository',
        doc.recordId
      );
    });
    res.json({ document: doc, activity });
  })
);

documentsRouter.post(
  '/:id/retrieve',
  asyncHandler((req, res) => {
    const doc = findAccessibleDocument(req, res);
    if (!doc) return;

    let activity!: ActivityEntry;
    store.update(() => {
      doc.retrievalCount += 1;
      doc.lastRetrievedAt = new Date().toISOString();
      activity = store.addActivity(
        req.authUser!,
        'retrieved',
        doc.title,
        `Retrieved read-only copy (${formatBytes(doc.sizeBytes)})`,
        doc.recordId
      );
    });
    res.json({ document: doc, activity });
  })
);

documentsRouter.post(
  '/bulk-trash',
  asyncHandler((req, res) => {
    const input = bulkTrashSchema.parse(req.body);
    const affected = store.data.documents.filter(
      (doc) =>
        input.docIds.includes(doc.id) &&
        doc.isTrashed === !input.restore &&
        canUserAccessDocument(doc, req.authUser!) &&
        canUserManageDocument(doc, req.authUser!)
    );
    if (affected.length === 0) {
      disallow(res, 403, 'No selected records allow this action with your current role.');
      return;
    }

    const now = new Date().toISOString();
    let activity!: ActivityEntry;
    store.update(() => {
      for (const doc of affected) {
        doc.isTrashed = !input.restore;
        if (input.restore) delete doc.trashedAt;
        else doc.trashedAt = now;
      }
      activity = store.addActivity(
        req.authUser!,
        input.restore ? 'restored' : 'trashed',
        `${affected.length} documents`,
        input.restore
          ? `Restored ${affected.length} records from Trash`
          : `Moved ${affected.length} records to Trash`
      );
    });

    res.json({ count: affected.length, documents: affected, activity });
  })
);

documentsRouter.delete(
  '/:id',
  asyncHandler((req, res) => {
    const doc = findManageableDocument(req, res);
    if (!doc) return;
    if (!needsTrashed(doc, res)) return;

    let activity!: ActivityEntry;
    store.update((db) => {
      db.documents = db.documents.filter((candidate) => candidate.id !== doc.id);
      activity = store.addActivity(
        req.authUser!,
        'deleted',
        doc.title,
        'Permanently deleted record from the central repository',
        doc.recordId
      );
    });
    removeStoredFile(doc);

    res.json({ activity });
  })
);

documentsRouter.post(
  '/bulk-delete',
  asyncHandler((req, res) => {
    const input = bulkDeleteSchema.parse(req.body);
    const targets = store.data.documents.filter(
      (doc) =>
        input.docIds.includes(doc.id) &&
        doc.isTrashed &&
        canUserAccessDocument(doc, req.authUser!) &&
        canUserManageDocument(doc, req.authUser!)
    );
    if (targets.length === 0) {
      disallow(res, 403, 'No selected records can be permanently deleted with your current role.');
      return;
    }

    const targetIds = new Set(targets.map((doc) => doc.id));
    let activity!: ActivityEntry;
    store.update((db) => {
      db.documents = db.documents.filter((doc) => !targetIds.has(doc.id));
      activity = store.addActivity(
        req.authUser!,
        'deleted',
        `${targets.length} documents`,
        `Permanently deleted ${targets.length} records from the central repository`
      );
    });
    for (const doc of targets) removeStoredFile(doc);

    res.json({ count: targets.length, activity });
  })
);
