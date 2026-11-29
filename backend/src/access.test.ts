import assert from 'node:assert/strict';
import test from 'node:test';
import { canUserAccessDocument, canUserManageDocument, nextRecordIds } from './access.js';
import type { DocumentRecord, UserAccount } from './types.js';

function user(overrides: Partial<UserAccount> = {}): UserAccount {
  return {
    id: 'usr-staff',
    fullName: 'Staff Member',
    email: 'staff@example.test',
    department: 'Operations',
    role: 'Staff',
    workstationId: 'WS-OPS-99',
    initials: 'SM',
    status: 'Active',
    lastActiveAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function document(overrides: Partial<DocumentRecord> = {}): DocumentRecord {
  return {
    id: 'doc-test',
    recordId: 'DOC-2026-9001',
    title: 'Test',
    fileName: 'test.pdf',
    extension: 'PDF',
    fileCategory: 'pdf',
    mimeType: 'application/pdf',
    sizeBytes: 10,
    folderId: 'fld-test',
    department: 'Finance & Payroll',
    ownerId: 'usr-owner',
    workstationOrigin: 'WS-FIN-01',
    accessScope: 'restricted',
    sharedWith: [],
    tags: [],
    description: '',
    uploadedAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    retrievalCount: 0,
    starredBy: [],
    isTrashed: false,
    checksum: 'sha256:test',
    storagePath: '/central/test/test.pdf',
    ...overrides,
  };
}

test('organization-scoped records are visible to active staff in any department', () => {
  assert.equal(canUserAccessDocument(document({ accessScope: 'organization' }), user()), true);
});

test('department-scoped records require a department match', () => {
  const doc = document({ accessScope: 'department', department: 'Finance & Payroll' });
  assert.equal(canUserAccessDocument(doc, user()), false);
  assert.equal(canUserAccessDocument(doc, user({ department: 'Finance & Payroll' })), true);
});

test('restricted records require ownership or an explicit grant', () => {
  const doc = document({ accessScope: 'restricted' });
  assert.equal(canUserAccessDocument(doc, user()), false);
  assert.equal(canUserAccessDocument(doc, user({ id: 'usr-owner' })), true);

  const granted = document({
    sharedWith: [
      {
        userId: 'usr-staff',
        permission: 'view',
        grantedAt: '2026-01-01T00:00:00.000Z',
        grantedBy: 'usr-owner',
      },
    ],
  });
  assert.equal(canUserAccessDocument(granted, user()), true);
  assert.equal(canUserManageDocument(granted, user()), false);
});

test('organize grants and administrators can manage records', () => {
  const granted = document({
    accessScope: 'organization',
    sharedWith: [
      {
        userId: 'usr-staff',
        permission: 'organize',
        grantedAt: '2026-01-01T00:00:00.000Z',
        grantedBy: 'usr-owner',
      },
    ],
  });
  assert.equal(canUserManageDocument(granted, user()), true);
  assert.equal(
    canUserManageDocument(
      document({ accessScope: 'organization' }),
      user({ role: 'Administrator' })
    ),
    true
  );
});

test('suspended users cannot access or manage records', () => {
  const doc = document({ accessScope: 'organization' });
  assert.equal(canUserAccessDocument(doc, user({ status: 'Suspended' })), false);
  assert.equal(canUserManageDocument(doc, user({ status: 'Suspended' })), false);
});

test('record IDs continue the highest sequence for the current year', () => {
  const docs = [
    document({ recordId: 'DOC-2026-0142' }),
    document({ recordId: 'DOC-2026-0007' }),
    document({ recordId: 'DOC-2025-0999' }),
  ];
  assert.deepEqual(nextRecordIds(docs, 3, new Date('2026-06-01T00:00:00Z')), [
    'DOC-2026-0143',
    'DOC-2026-0144',
    'DOC-2026-0145',
  ]);
});
