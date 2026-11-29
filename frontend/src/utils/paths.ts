import { recordYear } from './recordIds';

export function slugifyFolderName(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'general';
}

/** Builds the simulated central-server path for a record. */
export function buildStoragePath(folderName: string, fileName: string, recordId: string): string {
  return `/central/${slugifyFolderName(folderName)}/${recordYear(recordId)}/${fileName}`;
}
