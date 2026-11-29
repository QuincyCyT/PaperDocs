import { describe, expect, it } from 'vitest';
import { nextRecordIds, recordYear } from './recordIds';
import { makeDocument } from '../test/factories';

describe('nextRecordIds', () => {
  it('continues the highest sequence for the current year', () => {
    const documents = [
      makeDocument({ recordId: 'DOC-2026-0142' }),
      makeDocument({ recordId: 'DOC-2026-0007' }),
    ];
    expect(nextRecordIds(documents, 2, new Date('2026-06-01T12:00:00.000Z'))).toEqual([
      'DOC-2026-0143',
      'DOC-2026-0144',
    ]);
  });

  it('starts a fresh sequence when the calendar year changes', () => {
    const documents = [makeDocument({ recordId: 'DOC-2026-0142' })];
    expect(nextRecordIds(documents, 2, new Date('2027-01-02T12:00:00.000Z'))).toEqual([
      'DOC-2027-0001',
      'DOC-2027-0002',
    ]);
  });

  it('ignores unrelated record ID formats', () => {
    const documents = [
      makeDocument({ recordId: 'LEGACY-0042' }),
      makeDocument({ recordId: 'DOC-2026-0003' }),
    ];
    expect(nextRecordIds(documents, 1, new Date('2026-03-01T12:00:00.000Z'))).toEqual([
      'DOC-2026-0004',
    ]);
  });

  it('returns an empty list for non-positive counts', () => {
    expect(nextRecordIds([], 0)).toEqual([]);
    expect(nextRecordIds([], -1)).toEqual([]);
  });
});

describe('recordYear', () => {
  it('extracts the year from a record ID', () => {
    expect(recordYear('DOC-2026-0142')).toBe('2026');
  });

  it('falls back when the record ID has no year', () => {
    expect(recordYear('LEGACY-0042', 2030)).toBe('2030');
  });
});
