import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AccessScope,
  ActivityAction,
  ActivityEntry,
  DocumentRecord,
  FolderItem,
  ShareGrant,
  UserAccount,
  UserRole,
} from '../types/dms';
import type { UploadSubmission } from '../types/upload';
import type { SignInResult } from '../types/auth';
import {
  canUserAccessDocument,
  canUserManageDocument,
  formatBytes,
  getAccessScopeLabel,
  triggerDocumentDownload,
} from '../utils/formatters';
import { buildStoragePath } from '../utils/paths';
import * as api from '../api/client';
import {
  ApiError,
  clearStoredToken,
  documentFileUrl,
  getStoredToken,
  storeToken,
  type RepositorySnapshot,
} from '../api/client';

type ToastTone = 'success' | 'info';
type ShowToast = (text: string, tone?: ToastTone) => void;

interface UseRepositoryOptions {
  showToast: ShowToast;
}

let fallbackIdCounter = 0;

function uniqueId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  fallbackIdCounter += 1;
  return `${prefix}-${Date.now()}-${fallbackIdCounter}`;
}

export function useRepository({ showToast }: UseRepositoryOptions) {
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [activities, setActivities] = useState<ActivityEntry[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);

  const currentUser = useMemo(
    () => users.find((user) => user.id === currentUserId) ?? null,
    [users, currentUserId]
  );

  const usersById = useMemo(() => {
    const map: Record<string, UserAccount> = {};
    for (const user of users) map[user.id] = user;
    return map;
  }, [users]);

  const foldersById = useMemo(() => {
    const map: Record<string, FolderItem> = {};
    for (const folder of folders) map[folder.id] = folder;
    return map;
  }, [folders]);

  const applySnapshot = useCallback((snapshot: RepositorySnapshot, token: string | null) => {
    setUsers(snapshot.users);
    setFolders(snapshot.folders);
    setDocuments(
      snapshot.documents.map((doc) =>
        doc.hasStoredFile ? { ...doc, blobUrl: documentFileUrl(doc.id, token) } : doc
      )
    );
    setActivities(snapshot.activities);
    setCurrentUserId(snapshot.currentUser.id);
  }, []);

  const loadSignInUsers = useCallback(async () => {
    try {
      const list = await api.getPublicUsers();
      setUsers(list);
    } catch {
      setUsers([]);
    }
  }, []);

  const handleApiError = useCallback(
    (error: unknown, fallbackMessage: string) => {
      if (error instanceof ApiError && error.status === 401) {
        clearStoredToken();
        setCurrentUserId(null);
        setDocuments([]);
        setFolders([]);
        setActivities([]);
        void loadSignInUsers();
        showToast('Your repository session expired. Sign in again.', 'info');
        return;
      }
      showToast(error instanceof Error && error.message ? error.message : fallbackMessage, 'info');
    },
    [loadSignInUsers, showToast]
  );

  // Restore an existing session, or load the directory for the sign-in screen.
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const token = getStoredToken();
      if (!token) {
        try {
          const list = await api.getPublicUsers();
          if (!cancelled) setUsers(list);
        } catch (error) {
          if (!cancelled) {
            showToast(
              error instanceof Error
                ? error.message
                : 'Cannot reach the central repository server.',
              'info'
            );
          }
        } finally {
          if (!cancelled) setIsInitializing(false);
        }
        return;
      }

      try {
        const snapshot = await api.getRepository();
        if (!cancelled) applySnapshot(snapshot, token);
      } catch (error) {
        if (!cancelled) {
          if (error instanceof ApiError && error.status === 401) clearStoredToken();
          showToast(
            error instanceof Error ? error.message : 'Could not restore the repository session.',
            'info'
          );
          await loadSignInUsers();
        }
      } finally {
        if (!cancelled) setIsInitializing(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [applySnapshot, loadSignInUsers, showToast]);

  const refresh = useCallback(async () => {
    const token = getStoredToken();
    if (!token) return;
    try {
      const snapshot = await api.getRepository();
      applySnapshot(snapshot, token);
    } catch (error) {
      handleApiError(error, 'Could not refresh the repository.');
    }
  }, [applySnapshot, handleApiError]);

  const syncAfter = useCallback(
    (promise: Promise<unknown>, fallbackMessage: string) => {
      void promise
        .then(() => refresh())
        .catch((error) => {
          handleApiError(error, fallbackMessage);
          void refresh();
        });
    },
    [handleApiError, refresh]
  );

  const appendActivity = useCallback(
    (action: ActivityAction, targetName: string, details: string, recordId?: string) => {
      if (!currentUser) return;
      const entry: ActivityEntry = {
        id: uniqueId('act'),
        timestamp: new Date().toISOString(),
        actorId: currentUser.id,
        workstationId: currentUser.workstationId,
        action,
        targetName,
        recordId,
        details,
      };
      setActivities((prev) => [entry, ...prev]);
    },
    [currentUser]
  );

  const accessibleDocuments = useMemo(() => {
    if (!currentUser) return [];
    return documents.filter((doc) => canUserAccessDocument(doc, currentUser));
  }, [documents, currentUser]);

  const activeAccessibleDocs = useMemo(
    () => accessibleDocuments.filter((doc) => !doc.isTrashed),
    [accessibleDocuments]
  );

  const trashedAccessibleDocs = useMemo(
    () => accessibleDocuments.filter((doc) => doc.isTrashed),
    [accessibleDocuments]
  );

  const sectionCounts = useMemo(() => {
    if (!currentUser) {
      return { all: 0, shared: 0, recent: 0, starred: 0, trash: 0 };
    }
    return {
      all: activeAccessibleDocs.length,
      shared: activeAccessibleDocs.filter((doc) => doc.ownerId !== currentUser.id).length,
      recent: activeAccessibleDocs.filter((doc) => Boolean(doc.lastRetrievedAt)).length,
      starred: activeAccessibleDocs.filter((doc) => doc.starredBy.includes(currentUser.id)).length,
      trash: trashedAccessibleDocs.length,
    };
  }, [activeAccessibleDocs, trashedAccessibleDocs, currentUser]);

  const folderCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const doc of activeAccessibleDocs) {
      counts[doc.folderId] = (counts[doc.folderId] ?? 0) + 1;
    }
    return counts;
  }, [activeAccessibleDocs]);

  const totalStorageBytes = useMemo(
    () => documents.reduce((sum, doc) => sum + doc.sizeBytes, 0),
    [documents]
  );

  const totalRetrievals = useMemo(
    () => activeAccessibleDocs.reduce((sum, doc) => sum + doc.retrievalCount, 0),
    [activeAccessibleDocs]
  );

  const uploadDocuments = useCallback(
    async (payload: UploadSubmission): Promise<DocumentRecord[]> => {
      if (!currentUser) return [];

      const targetFolder = foldersById[payload.folderId] ?? folders[0];
      if (!targetFolder) {
        showToast('Create a folder before uploading a document.', 'info');
        return [];
      }

      try {
        const result = await api.uploadDocuments(payload);
        const token = getStoredToken();
        const created = result.documents.map((doc) =>
          doc.hasStoredFile ? { ...doc, blobUrl: documentFileUrl(doc.id, token) } : doc
        );

        setDocuments((prev) => [...created, ...prev]);
        setActivities((prev) => [...result.activities, ...prev]);

        if (created.length === 1) {
          showToast(
            `Stored "${created[0]!.title}" (${created[0]!.recordId}) in the central repository.`,
            'success'
          );
        } else {
          showToast(`Stored ${created.length} documents in ${targetFolder.name}.`, 'success');
        }
        return created;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          handleApiError(error, 'Your session expired.');
        } else {
          showToast(
            error instanceof Error ? error.message : 'The documents could not be stored.',
            'info'
          );
        }
        throw error;
      }
    },
    [currentUser, foldersById, folders, handleApiError, showToast]
  );

  const recordRetrieval = useCallback(
    (doc: DocumentRecord) => {
      const owner = usersById[doc.ownerId];
      triggerDocumentDownload(doc, owner?.fullName ?? 'Authorized Staff');
      const now = new Date().toISOString();
      setDocuments((prev) =>
        prev.map((item) =>
          item.id === doc.id
            ? {
                ...item,
                retrievalCount: item.retrievalCount + 1,
                lastRetrievedAt: now,
              }
            : item
        )
      );
      appendActivity(
        'retrieved',
        doc.title,
        `Retrieved read-only copy (${formatBytes(doc.sizeBytes)})`,
        doc.recordId
      );
      syncAfter(api.recordRetrieval(doc.id), 'Could not record the retrieval on the server.');
    },
    [appendActivity, syncAfter, usersById]
  );

  const downloadDocument = useCallback(
    (doc: DocumentRecord) => {
      if (!currentUser || !canUserAccessDocument(doc, currentUser)) {
        showToast('You do not have access to retrieve this record.', 'info');
        return;
      }
      recordRetrieval(doc);
      showToast(`Retrieved "${doc.fileName}" from the central repository.`);
    },
    [currentUser, recordRetrieval, showToast]
  );

  const downloadDocuments = useCallback(
    (docs: DocumentRecord[]) => {
      if (!currentUser) return;
      const allowed = docs.filter((doc) => canUserAccessDocument(doc, currentUser));
      if (allowed.length === 0) {
        showToast('No selected records allow retrieval with your current permissions.', 'info');
        return;
      }
      for (const doc of allowed) recordRetrieval(doc);
      showToast(
        allowed.length === 1
          ? `Retrieved "${allowed[0]!.fileName}".`
          : `Retrieved ${allowed.length} records from the central repository.`
      );
    },
    [currentUser, recordRetrieval, showToast]
  );

  const saveAccess = useCallback(
    (docId: string, scope: AccessScope, grants: ShareGrant[]): boolean => {
      if (!currentUser) return false;
      const target = documents.find((doc) => doc.id === docId);
      if (!target || !canUserManageDocument(target, currentUser)) {
        showToast('Your account does not allow changing this record’s access policy.', 'info');
        return false;
      }
      const now = new Date().toISOString();
      setDocuments((prev) =>
        prev.map((doc) =>
          doc.id === docId
            ? { ...doc, accessScope: scope, sharedWith: grants, updatedAt: now }
            : doc
        )
      );
      appendActivity(
        'shared',
        target.title,
        `Updated access policy to ${getAccessScopeLabel(scope)} (${grants.length} direct ${
          grants.length === 1 ? 'grant' : 'grants'
        })`,
        target.recordId
      );
      syncAfter(
        api.saveAccess(docId, scope, grants),
        'Could not update the access policy on the server.'
      );
      showToast(`Updated shared access settings for "${target.title}".`);
      return true;
    },
    [currentUser, documents, appendActivity, showToast, syncAfter]
  );

  const saveOrganize = useCallback(
    (
      docId: string,
      updates: { title: string; folderId: string; tags: string[]; description: string }
    ): boolean => {
      if (!currentUser) return false;
      const target = documents.find((doc) => doc.id === docId);
      const nextFolder = foldersById[updates.folderId];
      if (!target || !nextFolder) return false;
      if (!canUserManageDocument(target, currentUser)) {
        showToast('Your account does not allow editing this record.', 'info');
        return false;
      }
      const title = updates.title.trim();
      if (!title) {
        showToast('A document title is required.', 'info');
        return false;
      }
      const now = new Date().toISOString();
      setDocuments((prev) =>
        prev.map((doc) =>
          doc.id === docId
            ? {
                ...doc,
                title,
                folderId: updates.folderId,
                department: nextFolder.department,
                tags: updates.tags,
                description: updates.description,
                storagePath: buildStoragePath(nextFolder.name, doc.fileName, doc.recordId),
                updatedAt: now,
              }
            : doc
        )
      );
      appendActivity(
        'organized',
        title,
        `Filed in ${nextFolder.name} with ${updates.tags.length} search keywords`,
        target.recordId
      );
      syncAfter(
        api.saveOrganize(docId, { ...updates, title }),
        'Could not save the record organization on the server.'
      );
      showToast(`Updated record organization for "${title}".`);
      return true;
    },
    [currentUser, documents, foldersById, appendActivity, showToast, syncAfter]
  );

  const bulkMove = useCallback(
    (docIds: string[], folderId: string): number => {
      if (!currentUser) return 0;
      const targetFolder = foldersById[folderId];
      if (!targetFolder) return 0;
      const movable = documents.filter(
        (doc) => docIds.includes(doc.id) && canUserManageDocument(doc, currentUser)
      );
      if (movable.length === 0) {
        showToast(
          'None of the selected records can be moved with your current permissions.',
          'info'
        );
        return 0;
      }
      const movableIds = new Set(movable.map((doc) => doc.id));
      const now = new Date().toISOString();
      setDocuments((prev) =>
        prev.map((doc) =>
          movableIds.has(doc.id)
            ? {
                ...doc,
                folderId,
                department: targetFolder.department,
                storagePath: buildStoragePath(targetFolder.name, doc.fileName, doc.recordId),
                updatedAt: now,
              }
            : doc
        )
      );
      appendActivity(
        'organized',
        `${movable.length} documents`,
        `Moved ${movable.length} selected records to ${targetFolder.name}`
      );
      syncAfter(
        api.bulkMove(docIds, folderId),
        'Could not move the selected records on the server.'
      );
      showToast(`Moved ${movable.length} records into "${targetFolder.name}".`);
      return movable.length;
    },
    [currentUser, documents, foldersById, appendActivity, showToast, syncAfter]
  );

  const toggleStar = useCallback(
    (docId: string) => {
      if (!currentUser) return;
      const target = documents.find((doc) => doc.id === docId);
      if (!target || !canUserAccessDocument(target, currentUser)) return;
      const isStarred = target.starredBy.includes(currentUser.id);
      setDocuments((prev) =>
        prev.map((doc) => {
          if (doc.id !== docId) return doc;
          return {
            ...doc,
            starredBy: isStarred
              ? doc.starredBy.filter((userId) => userId !== currentUser.id)
              : [...doc.starredBy, currentUser.id],
          };
        })
      );
      appendActivity(
        isStarred ? 'unstarred' : 'starred',
        target.title,
        isStarred ? 'Removed record bookmark' : 'Bookmarked record for quick retrieval',
        target.recordId
      );
      syncAfter(api.toggleStar(docId), 'Could not update the bookmark on the server.');
    },
    [currentUser, documents, appendActivity, syncAfter]
  );

  const trashDocument = useCallback(
    (docId: string): boolean => {
      if (!currentUser) return false;
      const target = documents.find((doc) => doc.id === docId);
      if (!target || target.isTrashed) return false;
      if (!canUserManageDocument(target, currentUser)) {
        showToast('Your account does not allow moving this record to Trash.', 'info');
        return false;
      }
      const now = new Date().toISOString();
      setDocuments((prev) =>
        prev.map((doc) => (doc.id === docId ? { ...doc, isTrashed: true, trashedAt: now } : doc))
      );
      appendActivity('trashed', target.title, 'Moved record to Trash', target.recordId);
      syncAfter(api.trashDocument(docId), 'Could not move the record to Trash on the server.');
      showToast(`Moved "${target.title}" to Trash.`, 'info');
      return true;
    },
    [currentUser, documents, appendActivity, showToast, syncAfter]
  );

  const restoreDocument = useCallback(
    (docId: string): boolean => {
      if (!currentUser) return false;
      const target = documents.find((doc) => doc.id === docId);
      if (!target || !target.isTrashed) return false;
      if (!canUserManageDocument(target, currentUser)) {
        showToast('Your account does not allow restoring this record.', 'info');
        return false;
      }
      setDocuments((prev) =>
        prev.map((doc) =>
          doc.id === docId ? { ...doc, isTrashed: false, trashedAt: undefined } : doc
        )
      );
      appendActivity(
        'restored',
        target.title,
        'Restored record from Trash to repository',
        target.recordId
      );
      syncAfter(api.restoreDocument(docId), 'Could not restore the record on the server.');
      showToast(`Restored "${target.title}" to the active repository.`);
      return true;
    },
    [currentUser, documents, appendActivity, showToast, syncAfter]
  );

  const deleteDocumentPermanently = useCallback(
    (docId: string): boolean => {
      if (!currentUser) return false;
      const target = documents.find((doc) => doc.id === docId);
      if (!target || !target.isTrashed) return false;
      if (!canUserManageDocument(target, currentUser)) {
        showToast('Your account does not allow permanently deleting this record.', 'info');
        return false;
      }
      setDocuments((prev) => prev.filter((doc) => doc.id !== docId));
      appendActivity(
        'deleted',
        target.title,
        'Permanently deleted record from the central repository',
        target.recordId
      );
      syncAfter(
        api.deletePermanently(docId),
        'Could not permanently delete the record on the server.'
      );
      showToast(`Permanently removed "${target.title}" from the central repository.`, 'info');
      return true;
    },
    [currentUser, documents, appendActivity, showToast, syncAfter]
  );

  const deleteDocumentsPermanently = useCallback(
    (docIds: string[]): number => {
      if (!currentUser) return 0;
      const targets = documents.filter(
        (doc) => docIds.includes(doc.id) && doc.isTrashed && canUserManageDocument(doc, currentUser)
      );
      if (targets.length === 0) {
        showToast('No selected records can be permanently deleted with your current role.', 'info');
        return 0;
      }

      const targetIds = new Set(targets.map((doc) => doc.id));
      setDocuments((prev) => prev.filter((doc) => !targetIds.has(doc.id)));
      appendActivity(
        'deleted',
        `${targets.length} documents`,
        `Permanently deleted ${targets.length} records from the central repository`
      );
      syncAfter(
        api.bulkDeletePermanently(targets.map((doc) => doc.id)),
        'Could not permanently delete the selected records on the server.'
      );
      showToast(
        `Permanently removed ${targets.length} ${
          targets.length === 1 ? 'record' : 'records'
        } from the central repository.`,
        'info'
      );
      return targets.length;
    },
    [currentUser, documents, appendActivity, showToast, syncAfter]
  );

  const bulkTrashOrRestore = useCallback(
    (docIds: string[], restore: boolean): number => {
      if (!currentUser) return 0;
      const affected = documents.filter(
        (doc) =>
          docIds.includes(doc.id) &&
          doc.isTrashed === !restore &&
          canUserManageDocument(doc, currentUser)
      );
      if (affected.length === 0) {
        showToast('No selected records allow this action with your current role.', 'info');
        return 0;
      }
      const affectedIds = new Set(affected.map((doc) => doc.id));
      const now = new Date().toISOString();
      setDocuments((prev) =>
        prev.map((doc) =>
          affectedIds.has(doc.id)
            ? { ...doc, isTrashed: !restore, trashedAt: restore ? undefined : now }
            : doc
        )
      );
      appendActivity(
        restore ? 'restored' : 'trashed',
        `${affected.length} documents`,
        restore
          ? `Restored ${affected.length} records from Trash`
          : `Moved ${affected.length} records to Trash`
      );
      syncAfter(
        api.bulkTrashOrRestore(docIds, restore),
        restore
          ? 'Could not restore the selected records on the server.'
          : 'Could not move the selected records to Trash on the server.'
      );
      showToast(
        restore
          ? `Restored ${affected.length} records to the repository.`
          : `Moved ${affected.length} records to Trash.`,
        restore ? 'success' : 'info'
      );
      return affected.length;
    },
    [currentUser, documents, appendActivity, showToast, syncAfter]
  );

  const createFolder = useCallback(
    (name: string, department: string, description: string): FolderItem | null => {
      if (!currentUser) return null;
      const trimmedName = name.trim();
      if (!trimmedName) return null;
      if (folders.some((folder) => folder.name.toLowerCase() === trimmedName.toLowerCase())) {
        showToast(`A folder named "${trimmedName}" already exists.`, 'info');
        return null;
      }
      const newFolder: FolderItem = {
        id: uniqueId('fld'),
        name: trimmedName,
        department,
        description: description || `Central repository folder for ${department}.`,
        createdBy: currentUser.id,
        createdAt: new Date().toISOString(),
      };
      setFolders((prev) => [...prev, newFolder]);
      appendActivity('folder_created', trimmedName, `Created central folder under ${department}`);
      syncAfter(api.createFolder({ ...newFolder }), 'Could not create the folder on the server.');
      showToast(`Created central folder "${trimmedName}".`);
      return newFolder;
    },
    [currentUser, folders, appendActivity, showToast, syncAfter]
  );

  const signIn = useCallback(
    async (email: string, password: string, remember = true): Promise<SignInResult> => {
      try {
        const result = await api.login(email, password);
        storeToken(result.token, remember);
        const snapshot = await api.getRepository();
        applySnapshot(snapshot, result.token);
        showToast(`Signed in as ${result.user.fullName} (${result.user.role}).`, 'info');
        return { success: true };
      } catch (error) {
        clearStoredToken();
        return {
          success: false,
          error: error instanceof Error ? error.message : 'That account could not sign in.',
        };
      }
    },
    [applySnapshot, showToast]
  );

  const switchUser = useCallback(
    async (userId: string): Promise<boolean> => {
      try {
        const result = await api.switchUser(userId);
        storeToken(result.token, api.isPersistentSession());
        const snapshot = await api.getRepository();
        applySnapshot(snapshot, result.token);
        showToast(`Switched session to ${result.user.fullName} (${result.user.role}).`, 'info');
        return true;
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Only active accounts can be switched to.',
          'info'
        );
        return false;
      }
    },
    [applySnapshot, showToast]
  );

  const signOut = useCallback(() => {
    void api.logout().catch(() => {
      // The local session is cleared even if the server is unreachable.
    });
    clearStoredToken();
    setCurrentUserId(null);
    setFolders([]);
    setDocuments([]);
    setActivities([]);
    void loadSignInUsers();
  }, [loadSignInUsers]);

  const addUser = useCallback(
    (input: Omit<UserAccount, 'id' | 'initials' | 'lastActiveAt' | 'status'>): boolean => {
      if (currentUser?.role !== 'Administrator') {
        showToast('Only Records Administrators can authorize new accounts.', 'info');
        return false;
      }
      if (users.some((user) => user.email.toLowerCase() === input.email.trim().toLowerCase())) {
        showToast('An account with that work email already exists.', 'info');
        return false;
      }
      if (
        users.some(
          (user) => user.workstationId.toLowerCase() === input.workstationId.trim().toLowerCase()
        )
      ) {
        showToast('That workstation ID is already assigned to another account.', 'info');
        return false;
      }
      const initials = input.fullName
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('');
      const newUser: UserAccount = {
        ...input,
        email: input.email.trim().toLowerCase(),
        workstationId: input.workstationId.trim().toUpperCase(),
        id: uniqueId('usr'),
        initials: initials || 'US',
        status: 'Active',
        lastActiveAt: new Date().toISOString(),
      };
      setUsers((prev) => [...prev, newUser]);
      appendActivity(
        'user_updated',
        newUser.fullName,
        `Authorized new ${newUser.role} account on workstation ${newUser.workstationId}`
      );
      syncAfter(api.addUser({ ...newUser }), 'Could not authorize the account on the server.');
      showToast(`Authorized ${newUser.fullName} (${newUser.workstationId}).`);
      return true;
    },
    [currentUser, users, appendActivity, showToast, syncAfter]
  );

  const toggleUserStatus = useCallback(
    (userId: string) => {
      if (currentUser?.role !== 'Administrator') {
        showToast('Only Records Administrators can change account status.', 'info');
        return;
      }
      const target = users.find((user) => user.id === userId);
      if (!target) return;
      if (target.id === currentUser.id) {
        showToast('You cannot suspend your own active session.', 'info');
        return;
      }
      const activeAdmins = users.filter(
        (user) => user.role === 'Administrator' && user.status === 'Active'
      );
      if (
        target.status === 'Active' &&
        target.role === 'Administrator' &&
        activeAdmins.length <= 1
      ) {
        showToast('At least one active Administrator must remain.', 'info');
        return;
      }
      const nextStatus = target.status === 'Active' ? 'Suspended' : 'Active';
      setUsers((prev) =>
        prev.map((user) => (user.id === userId ? { ...user, status: nextStatus } : user))
      );
      appendActivity(
        'user_updated',
        target.fullName,
        `Changed account authorization status to ${nextStatus}`
      );
      syncAfter(
        api.updateUser(userId, { status: nextStatus }),
        'Could not update the account status on the server.'
      );
      showToast(`${target.fullName} status changed to ${nextStatus}.`, 'info');
    },
    [currentUser, users, appendActivity, showToast, syncAfter]
  );

  const updateUserRole = useCallback(
    (userId: string, role: UserRole) => {
      if (currentUser?.role !== 'Administrator') {
        showToast('Only Records Administrators can change role assignments.', 'info');
        return;
      }
      const target = users.find((user) => user.id === userId);
      if (!target) return;
      if (target.id === currentUser.id) {
        showToast('You cannot change your own role.', 'info');
        return;
      }
      const activeAdmins = users.filter(
        (user) => user.role === 'Administrator' && user.status === 'Active'
      );
      if (
        target.role === 'Administrator' &&
        target.status === 'Active' &&
        role !== 'Administrator' &&
        activeAdmins.length <= 1
      ) {
        showToast('At least one active Administrator must remain.', 'info');
        return;
      }
      setUsers((prev) => prev.map((user) => (user.id === userId ? { ...user, role } : user)));
      appendActivity('user_updated', target.fullName, `Updated role to ${role}`);
      syncAfter(
        api.updateUser(userId, { role }),
        'Could not update the account role on the server.'
      );
      showToast(`Updated ${target.fullName} to ${role}.`);
    },
    [currentUser, users, appendActivity, showToast, syncAfter]
  );

  const resetDemo = useCallback(() => {
    void api
      .resetDemo()
      .then(({ token, repository }) => {
        storeToken(token, api.isPersistentSession());
        applySnapshot(repository, token);
        showToast('Demo repository restored to the original seed data.');
      })
      .catch((error) => {
        handleApiError(error, 'Could not reset the demo repository.');
      });
  }, [applySnapshot, handleApiError, showToast]);

  return {
    isInitializing,
    users,
    folders,
    documents,
    activities,
    currentUserId,
    currentUser,
    usersById,
    foldersById,
    accessibleDocuments,
    activeAccessibleDocs,
    trashedAccessibleDocs,
    sectionCounts,
    folderCounts,
    totalStorageBytes,
    totalRetrievals,
    uploadDocuments,
    downloadDocument,
    downloadDocuments,
    saveAccess,
    saveOrganize,
    bulkMove,
    toggleStar,
    trashDocument,
    restoreDocument,
    deleteDocumentPermanently,
    deleteDocumentsPermanently,
    bulkTrashOrRestore,
    createFolder,
    signIn,
    switchUser,
    signOut,
    addUser,
    toggleUserStatus,
    updateUserRole,
    resetDemo,
  };
}

export type RepositoryController = ReturnType<typeof useRepository>;
