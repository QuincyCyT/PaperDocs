import { describe, expect, it } from 'vitest';
import {
  canUserAccessDocument,
  canUserManageDocument,
  detectFileCategory,
  formatBytes,
  generateChecksum,
  getExtension,
  isDocumentStarredBy,
} from './formatters';
import { makeDocument, makeUser } from '../test/factories';

describe('formatBytes', () => {
  it('formats zero and bytes without decimals', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
  });

  it('formats kilobytes and megabytes with readable precision', () => {
    expect(formatBytes(1024)).toBe('1.00 KB');
    expect(formatBytes(1536)).toBe('1.50 KB');
    expect(formatBytes(1024 * 1024)).toBe('1.00 MB');
  });

  it('drops decimals for large values', () => {
    expect(formatBytes(150 * 1024)).toBe('150 KB');
  });
});

describe('detectFileCategory', () => {
  it('detects categories by extension', () => {
    expect(detectFileCategory('report.pdf')).toBe('pdf');
    expect(detectFileCategory('budget.xlsx')).toBe('spreadsheet');
    expect(detectFileCategory('deck.pptx')).toBe('presentation');
    expect(detectFileCategory('photo.png')).toBe('image');
    expect(detectFileCategory('backup.zip')).toBe('archive');
    expect(detectFileCategory('memo.docx')).toBe('document');
  });

  it('falls back to MIME type when the extension is unknown', () => {
    expect(detectFileCategory('download', 'application/pdf')).toBe('pdf');
    expect(detectFileCategory('download', 'image/webp')).toBe('image');
    expect(detectFileCategory('download', 'text/csv')).toBe('spreadsheet');
  });
});

describe('getExtension', () => {
  it('returns the final extension in uppercase', () => {
    expect(getExtension('archive.tar.gz')).toBe('GZ');
    expect(getExtension('readme')).toBe('FILE');
  });
});

describe('document access rules', () => {
  it('denies suspended accounts even when they are administrators', () => {
    const admin = makeUser({ role: 'Administrator', status: 'Suspended' });
    const doc = makeDocument({ accessScope: 'organization' });
    expect(canUserAccessDocument(doc, admin)).toBe(false);
    expect(canUserManageDocument(doc, admin)).toBe(false);
  });

  it('allows administrators and owners', () => {
    const admin = makeUser({ role: 'Administrator' });
    const owner = makeUser();
    const doc = makeDocument({ ownerId: owner.id, accessScope: 'restricted' });
    expect(canUserAccessDocument(doc, admin)).toBe(true);
    expect(canUserAccessDocument(doc, owner)).toBe(true);
    expect(canUserManageDocument(doc, owner)).toBe(true);
  });

  it('allows matching departments for department-scoped records', () => {
    const colleague = makeUser({ department: 'Operations' });
    const outsider = makeUser({ department: 'Finance & Payroll' });
    const doc = makeDocument({ accessScope: 'department', department: 'Operations' });
    expect(canUserAccessDocument(doc, colleague)).toBe(true);
    expect(canUserAccessDocument(doc, outsider)).toBe(false);
  });

  it('honors direct grants for restricted records', () => {
    const viewer = makeUser();
    const organizer = makeUser();
    const doc = makeDocument({
      accessScope: 'restricted',
      sharedWith: [
        {
          userId: viewer.id,
          permission: 'view',
          grantedAt: '2026-01-01T00:00:00.000Z',
          grantedBy: 'usr-owner',
        },
        {
          userId: organizer.id,
          permission: 'organize',
          grantedAt: '2026-01-01T00:00:00.000Z',
          grantedBy: 'usr-owner',
        },
      ],
    });

    expect(canUserAccessDocument(doc, viewer)).toBe(true);
    expect(canUserManageDocument(doc, viewer)).toBe(false);
    expect(canUserAccessDocument(doc, organizer)).toBe(true);
    expect(canUserManageDocument(doc, organizer)).toBe(true);
  });
});

describe('isDocumentStarredBy', () => {
  it('scopes stars to individual users', () => {
    const doc = makeDocument({ starredBy: ['usr-a'] });
    expect(isDocumentStarredBy(doc, 'usr-a')).toBe(true);
    expect(isDocumentStarredBy(doc, 'usr-b')).toBe(false);
  });
});

describe('generateChecksum', () => {
  it('is deterministic and uses a sha256 label', () => {
    const first = generateChecksum('record-1');
    const second = generateChecksum('record-1');
    expect(first).toBe(second);
    expect(first).toMatch(/^sha256:[0-9a-f]{16}$/);
    expect(generateChecksum('record-2')).not.toBe(first);
  });
});
