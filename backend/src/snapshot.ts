import { canUserAccessDocument, canViewActivity, sanitizeUser } from './access.js';
import type { RepositorySnapshot, StoredUser } from './types.js';
import { store } from './store.js';

export function buildSnapshot(user: StoredUser): RepositorySnapshot {
  const accessible = store.data.documents.filter((doc) => canUserAccessDocument(doc, user));
  const accessibleRecordIds = new Set(accessible.map((doc) => doc.recordId));

  return {
    users: store.users().map(sanitizeUser),
    folders: store.data.folders,
    documents: accessible,
    activities: store.data.activities.filter((activity) =>
      canViewActivity(activity, accessibleRecordIds)
    ),
    currentUser: sanitizeUser(user),
  };
}
