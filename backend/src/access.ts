import type {
  ActivityEntry,
  DocumentRecord,
  FileCategory,
  StoredUser,
  UserAccount,
} from './types.js';

export function sanitizeUser(user: StoredUser): UserAccount {
  const { passwordHash: _passwordHash, passwordSalt: _passwordSalt, ...publicFields } = user;
  return publicFields;
}

/** Mirrors the frontend access rules so the API never leaks inaccessible records. */
export function canUserAccessDocument(doc: DocumentRecord, user: UserAccount): boolean {
  if (user.status !== 'Active') return false;
  if (user.role === 'Administrator') return true;
  if (doc.ownerId === user.id) return true;
  if (doc.accessScope === 'organization') return true;
  if (doc.accessScope === 'department' && doc.department === user.department) return true;
  return doc.sharedWith.some((grant) => grant.userId === user.id);
}

export function canUserManageDocument(doc: DocumentRecord, user: UserAccount): boolean {
  if (user.status !== 'Active') return false;
  if (user.role === 'Administrator') return true;
  if (doc.ownerId === user.id) return true;
  const grant = doc.sharedWith.find((candidate) => candidate.userId === user.id);
  return grant?.permission === 'organize';
}

export function canViewActivity(
  activity: ActivityEntry,
  accessibleRecordIds: Set<string>
): boolean {
  if (!activity.recordId) return true;
  return accessibleRecordIds.has(activity.recordId);
}

export function detectFileCategory(fileName: string, mimeType = ''): FileCategory {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'pdf' || mimeType.includes('pdf')) return 'pdf';
  if (
    ['xls', 'xlsx', 'csv', 'ods'].includes(ext) ||
    mimeType.includes('sheet') ||
    mimeType.includes('csv')
  ) {
    return 'spreadsheet';
  }
  if (['ppt', 'pptx', 'odp', 'key'].includes(ext) || mimeType.includes('presentation')) {
    return 'presentation';
  }
  if (
    ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp', 'tif', 'tiff'].includes(ext) ||
    mimeType.startsWith('image/')
  ) {
    return 'image';
  }
  if (['zip', 'tar', 'gz', '7z', 'rar'].includes(ext)) {
    return 'archive';
  }
  return 'document';
}

export function getExtension(fileName: string): string {
  const parts = fileName.split('.');
  if (parts.length < 2) return 'FILE';
  return parts[parts.length - 1]!.toUpperCase();
}

export function slugifyFolderName(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'general';
}

export function recordYear(recordId: string, fallback = new Date().getFullYear()): string {
  const match = /^DOC-(\d{4})-/.exec(recordId);
  return match?.[1] ?? String(fallback);
}

export function buildStoragePath(folderName: string, fileName: string, recordId: string): string {
  return `/central/${slugifyFolderName(folderName)}/${recordYear(recordId)}/${fileName}`;
}

export function nextRecordIds(
  documents: DocumentRecord[],
  count: number,
  now = new Date()
): string[] {
  if (count <= 0) return [];
  const prefix = `DOC-${now.getFullYear()}-`;
  let highest = 0;
  for (const doc of documents) {
    if (!doc.recordId.startsWith(prefix)) continue;
    const sequence = Number.parseInt(doc.recordId.slice(prefix.length), 10);
    if (Number.isFinite(sequence) && sequence > highest) highest = sequence;
  }
  return Array.from({ length: count }, (_, index) => {
    const sequence = String(highest + index + 1).padStart(4, '0');
    return `${prefix}${sequence}`;
  });
}

export function safeFileExtension(fileName: string): string {
  const ext =
    fileName
      .split('.')
      .pop()
      ?.toLowerCase()
      .replace(/[^a-z0-9]/g, '') ?? '';
  return ext ? `.${ext}` : '';
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const k = 1024;
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), units.length - 1);
  const value = bytes / Math.pow(k, i);
  return `${value >= 100 || i === 0 ? value.toFixed(0) : value.toFixed(2)} ${units[i]}`;
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}
