import type { DocumentRecord, UserAccount } from '../types/dms';

let userCounter = 0;
let documentCounter = 0;

export function makeUser(overrides: Partial<UserAccount> = {}): UserAccount {
  userCounter += 1;
  return {
    id: `usr-${userCounter}`,
    fullName: `User ${userCounter}`,
    email: `user${userCounter}@example.test`,
    department: 'Operations',
    role: 'Staff',
    workstationId: `WS-TEST-${userCounter}`,
    initials: `U${userCounter}`,
    status: 'Active',
    lastActiveAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

export function makeDocument(overrides: Partial<DocumentRecord> = {}): DocumentRecord {
  documentCounter += 1;
  return {
    id: `doc-${documentCounter}`,
    recordId: `DOC-2026-${String(documentCounter).padStart(4, '0')}`,
    title: `Document ${documentCounter}`,
    fileName: `document-${documentCounter}.pdf`,
    extension: 'PDF',
    fileCategory: 'pdf',
    mimeType: 'application/pdf',
    sizeBytes: 1024,
    folderId: 'fld-ops',
    department: 'Operations',
    ownerId: 'usr-owner',
    workstationOrigin: 'WS-TEST-1',
    accessScope: 'organization',
    sharedWith: [],
    tags: [],
    description: 'Test document',
    uploadedAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    retrievalCount: 0,
    starredBy: [],
    isTrashed: false,
    checksum: 'sha256:test',
    storagePath: '/central/operations/2026/document.pdf',
    ...overrides,
  };
}

export function makeDocumentMap(documents: DocumentRecord[]): Record<string, DocumentRecord> {
  return Object.fromEntries(documents.map((doc) => [doc.id, doc]));
}

export function makeUserMap(users: UserAccount[]): Record<string, UserAccount> {
  return Object.fromEntries(users.map((user) => [user.id, user]));
}
