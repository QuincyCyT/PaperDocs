import { describe, expect, it } from 'vitest';
import { buildStoragePath, slugifyFolderName } from './paths';

describe('slugifyFolderName', () => {
  it('normalizes spaces and punctuation', () => {
    expect(slugifyFolderName('Finance & Payroll')).toBe('finance-payroll');
    expect(slugifyFolderName('  IT / Infrastructure  ')).toBe('it-infrastructure');
  });

  it('falls back for names with no usable characters', () => {
    expect(slugifyFolderName('---')).toBe('general');
  });
});

describe('buildStoragePath', () => {
  it('uses the folder slug and the record year', () => {
    expect(buildStoragePath('Finance & Payroll', 'Q4_2026_Budget.xlsx', 'DOC-2026-0142')).toBe(
      '/central/finance-payroll/2026/Q4_2026_Budget.xlsx'
    );
  });

  it('falls back to the current year for unrecognized record IDs', () => {
    const path = buildStoragePath('Operations', 'notes.txt', 'LEGACY-1');
    expect(path).toMatch(/^\/central\/operations\/\d{4}\/notes\.txt$/);
  });
});
