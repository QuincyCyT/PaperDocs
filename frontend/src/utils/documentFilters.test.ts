import { describe, expect, it } from 'vitest';
import type { FolderItem } from '../types/dms';
import type { DocumentFilterOptions } from './documentFilters';
import { filterAndSortDocuments } from './documentFilters';
import { makeDocument, makeUser, makeUserMap } from '../test/factories';

const currentUser = makeUser({
  id: 'usr-current',
  fullName: 'Current User',
  department: 'Operations',
});
const otherUser = makeUser({
  id: 'usr-other',
  fullName: 'Other User',
  department: 'Finance & Payroll',
});

const foldersById: Record<string, FolderItem> = {
  'fld-ops': {
    id: 'fld-ops',
    name: 'Operations',
    department: 'Operations',
    description: 'Operations records',
    createdBy: currentUser.id,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  'fld-fin': {
    id: 'fld-fin',
    name: 'Finance & Payroll',
    department: 'Finance & Payroll',
    description: 'Finance records',
    createdBy: otherUser.id,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
};

const ownDocument = makeDocument({
  id: 'doc-own',
  recordId: 'DOC-2026-0003',
  title: 'Alpha Budget',
  ownerId: currentUser.id,
  department: 'Operations',
  folderId: 'fld-ops',
  accessScope: 'organization',
  tags: ['Budget'],
  sizeBytes: 300,
  updatedAt: '2026-01-03T00:00:00.000Z',
});

const sharedDocument = makeDocument({
  id: 'doc-shared',
  recordId: 'DOC-2026-0001',
  title: 'Beta Handbook',
  ownerId: otherUser.id,
  department: 'Finance & Payroll',
  folderId: 'fld-ops',
  accessScope: 'organization',
  tags: ['Policy'],
  sizeBytes: 100,
  updatedAt: '2026-01-01T00:00:00.000Z',
  starredBy: [currentUser.id],
});

const financeDocument = makeDocument({
  id: 'doc-finance',
  recordId: 'DOC-2026-0002',
  title: 'Gamma Roster',
  ownerId: otherUser.id,
  department: 'Finance & Payroll',
  folderId: 'fld-fin',
  accessScope: 'department',
  tags: ['Schedule'],
  sizeBytes: 200,
  updatedAt: '2026-01-02T00:00:00.000Z',
});

const trashedDocument = makeDocument({
  id: 'doc-trash',
  recordId: 'DOC-2026-0004',
  title: 'Zeta Draft',
  ownerId: currentUser.id,
  tags: ['Draft'],
  sizeBytes: 50,
  isTrashed: true,
  trashedAt: '2026-01-04T00:00:00.000Z',
});

const usersById = makeUserMap([currentUser, otherUser]);

function applyFilters(overrides: Partial<DocumentFilterOptions> = {}) {
  return filterAndSortDocuments({
    documents: [ownDocument, sharedDocument, financeDocument, trashedDocument],
    section: 'all',
    folderId: null,
    currentUserId: currentUser.id,
    searchQuery: '',
    category: 'all',
    scope: 'all',
    sortField: 'updatedAt',
    sortDirection: 'desc',
    usersById,
    foldersById,
    ...overrides,
  });
}

describe('filterAndSortDocuments', () => {
  it('excludes trashed records from normal views', () => {
    const result = applyFilters();
    expect(result.map((doc) => doc.id)).toEqual(['doc-own', 'doc-finance', 'doc-shared']);
  });

  it('shows only trashed records in the Trash section', () => {
    const result = applyFilters({ section: 'trash' });
    expect(result.map((doc) => doc.id)).toEqual(['doc-trash']);
  });

  it('treats Shared Access as records owned by other people', () => {
    const result = applyFilters({ section: 'shared' });
    expect(result.map((doc) => doc.id)).toEqual(['doc-finance', 'doc-shared']);
  });

  it('uses per-user stars for the Starred section', () => {
    const result = applyFilters({ section: 'starred' });
    expect(result.map((doc) => doc.id)).toEqual(['doc-shared']);

    const otherUsersResult = applyFilters({
      section: 'starred',
      currentUserId: otherUser.id,
    });
    expect(otherUsersResult).toEqual([]);
  });

  it('filters by folder', () => {
    const result = applyFilters({ folderId: 'fld-fin' });
    expect(result.map((doc) => doc.id)).toEqual(['doc-finance']);
  });

  it('searches titles, tags, departments, owners, folders, and record IDs', () => {
    expect(applyFilters({ searchQuery: 'policy' }).map((doc) => doc.id)).toEqual(['doc-shared']);
    expect(applyFilters({ searchQuery: 'finance' }).map((doc) => doc.id)).toEqual([
      'doc-finance',
      'doc-shared',
    ]);
    expect(applyFilters({ searchQuery: 'Other User' }).map((doc) => doc.id)).toEqual([
      'doc-finance',
      'doc-shared',
    ]);
    expect(applyFilters({ searchQuery: '0003' }).map((doc) => doc.id)).toEqual(['doc-own']);
  });

  it('applies category and access-scope filters', () => {
    expect(applyFilters({ category: 'document' }).map((doc) => doc.id)).toEqual([]);
    expect(applyFilters({ scope: 'department' }).map((doc) => doc.id)).toEqual(['doc-finance']);
  });

  it('sorts by title, size, record ID, and update date', () => {
    expect(
      applyFilters({ sortField: 'title', sortDirection: 'asc' }).map((doc) => doc.title)
    ).toEqual(['Alpha Budget', 'Beta Handbook', 'Gamma Roster']);
    expect(
      applyFilters({ sortField: 'title', sortDirection: 'desc' }).map((doc) => doc.title)
    ).toEqual(['Gamma Roster', 'Beta Handbook', 'Alpha Budget']);
    expect(
      applyFilters({ sortField: 'sizeBytes', sortDirection: 'asc' }).map((doc) => doc.sizeBytes)
    ).toEqual([100, 200, 300]);
    expect(
      applyFilters({ sortField: 'recordId', sortDirection: 'asc' }).map((doc) => doc.recordId)
    ).toEqual(['DOC-2026-0001', 'DOC-2026-0002', 'DOC-2026-0003']);
    expect(applyFilters().map((doc) => doc.id)).toEqual(['doc-own', 'doc-finance', 'doc-shared']);
  });
});
