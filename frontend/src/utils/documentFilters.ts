import type {
  AccessScope,
  DocumentRecord,
  FileCategory,
  FolderItem,
  NavSection,
  SortDirection,
  SortField,
  UserAccount,
} from '../types/dms';

export interface DocumentFilterOptions {
  documents: DocumentRecord[];
  section: NavSection;
  folderId: string | null;
  currentUserId: string;
  searchQuery: string;
  category: FileCategory | 'all';
  scope: AccessScope | 'all';
  sortField: SortField;
  sortDirection: SortDirection;
  usersById: Record<string, UserAccount>;
  foldersById: Record<string, FolderItem>;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/**
 * Applies the active section/folder, search, filters, and sorting to a list of
 * accessible documents. Trash is isolated from every other view.
 */
export function filterAndSortDocuments({
  documents,
  section,
  folderId,
  currentUserId,
  searchQuery,
  category,
  scope,
  sortField,
  sortDirection,
  usersById,
  foldersById,
}: DocumentFilterOptions): DocumentRecord[] {
  const isTrashSection = section === 'trash' && !folderId;

  let list = documents.filter((doc) => (isTrashSection ? doc.isTrashed : !doc.isTrashed));

  if (folderId) {
    list = list.filter((doc) => doc.folderId === folderId);
  } else if (section === 'shared') {
    list = list.filter((doc) => doc.ownerId !== currentUserId);
  } else if (section === 'recent') {
    list = list.filter((doc) => Boolean(doc.lastRetrievedAt));
  } else if (section === 'starred') {
    list = list.filter((doc) => doc.starredBy.includes(currentUserId));
  }

  if (category !== 'all') {
    list = list.filter((doc) => doc.fileCategory === category);
  }

  if (scope !== 'all') {
    list = list.filter((doc) => doc.accessScope === scope);
  }

  const query = searchQuery.trim().toLowerCase();
  if (query) {
    list = list.filter((doc) => {
      const owner = usersById[doc.ownerId];
      const folder = foldersById[doc.folderId];
      return (
        doc.title.toLowerCase().includes(query) ||
        doc.fileName.toLowerCase().includes(query) ||
        doc.recordId.toLowerCase().includes(query) ||
        doc.description.toLowerCase().includes(query) ||
        doc.department.toLowerCase().includes(query) ||
        (folder?.name.toLowerCase().includes(query) ?? false) ||
        (owner?.fullName.toLowerCase().includes(query) ?? false) ||
        doc.tags.some((tag) => tag.toLowerCase().includes(query))
      );
    });
  }

  return [...list].sort((a, b) => {
    let comparison = 0;
    switch (sortField) {
      case 'title':
        comparison = collator.compare(a.title, b.title);
        break;
      case 'recordId':
        comparison = collator.compare(a.recordId, b.recordId);
        break;
      case 'sizeBytes':
        comparison = a.sizeBytes - b.sizeBytes;
        break;
      case 'updatedAt':
        comparison = new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
        break;
    }
    return sortDirection === 'asc' ? comparison : -comparison;
  });
}
