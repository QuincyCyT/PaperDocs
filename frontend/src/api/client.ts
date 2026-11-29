import type {
  AccessScope,
  ActivityEntry,
  DocumentRecord,
  FolderItem,
  ShareGrant,
  UserAccount,
  UserRole,
} from '../types/dms';
import type { UploadSubmission } from '../types/upload';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '/api';
const TOKEN_KEY = 'paperlesslink.session.v1';

let inMemoryToken: string | null = null;

function getLocalStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function getSessionStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export interface RepositorySnapshot {
  users: UserAccount[];
  folders: FolderItem[];
  documents: DocumentRecord[];
  activities: ActivityEntry[];
  currentUser: UserAccount;
}

export interface LoginResult {
  token: string;
  user: UserAccount;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function getStoredToken(): string | null {
  const session = getSessionStorage();
  if (session) {
    try {
      const token = session.getItem(TOKEN_KEY);
      if (token) return token;
    } catch {
      // Fall through to persistent storage.
    }
  }

  const local = getLocalStorage();
  if (local) {
    try {
      const token = local.getItem(TOKEN_KEY);
      if (token) return token;
    } catch {
      // Fall back to the in-memory session.
    }
  }

  return inMemoryToken;
}

/**
 * Persists the session token. "Remember me" uses localStorage so the session
 * survives browser restarts; otherwise sessionStorage keeps it in this tab only.
 * Passwords are never stored here.
 */
export function storeToken(token: string, remember = true): void {
  inMemoryToken = token;
  const local = getLocalStorage();
  const session = getSessionStorage();

  try {
    if (remember) {
      local?.setItem(TOKEN_KEY, token);
      session?.removeItem(TOKEN_KEY);
    } else {
      session?.setItem(TOKEN_KEY, token);
      local?.removeItem(TOKEN_KEY);
    }
  } catch {
    // The session remains usable in memory for this tab even if storage is unavailable.
  }
}

/** True when the active token is the persistent "remember me" token. */
export function isPersistentSession(): boolean {
  const local = getLocalStorage();
  if (!local) return false;
  try {
    return Boolean(local.getItem(TOKEN_KEY));
  } catch {
    return false;
  }
}

export function clearStoredToken(): void {
  inMemoryToken = null;
  try {
    getSessionStorage()?.removeItem(TOKEN_KEY);
  } catch {
    // Ignore unavailable session storage.
  }
  try {
    getLocalStorage()?.removeItem(TOKEN_KEY);
  } catch {
    // Ignore unavailable local storage.
  }
}

async function request<T>(path: string, init: RequestInit = {}, token?: string | null): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  const authToken = token === undefined ? getStoredToken() : token;
  if (authToken) headers.set('Authorization', `Bearer ${authToken}`);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  } catch {
    throw new ApiError('Cannot reach the central server. Is the API running?', 0);
  }

  if (!response.ok) {
    let message = `Request failed (${response.status}).`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // Keep the generic status message.
    }
    throw new ApiError(message, response.status);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

function jsonBody(value: unknown): string {
  return JSON.stringify(value);
}

export async function getPublicUsers(): Promise<UserAccount[]> {
  const result = await request<{ users: UserAccount[] }>('/auth/users', {}, null);
  return result.users;
}

export function login(email: string, password: string): Promise<LoginResult> {
  return request<LoginResult>('/auth/login', {
    method: 'POST',
    body: jsonBody({ email, password }),
  });
}

export function switchUser(userId: string): Promise<LoginResult> {
  return request<LoginResult>(`/auth/switch/${encodeURIComponent(userId)}`, { method: 'POST' });
}

export function logout(): Promise<void> {
  return request<void>('/auth/logout', { method: 'POST' });
}

export function getRepository(): Promise<RepositorySnapshot> {
  return request<RepositorySnapshot>('/repository');
}

export function resetDemo(): Promise<{ token: string; repository: RepositorySnapshot }> {
  return request<{ token: string; repository: RepositorySnapshot }>('/repository/reset', {
    method: 'POST',
  });
}

export async function uploadDocuments(payload: UploadSubmission): Promise<{
  documents: DocumentRecord[];
  activities: ActivityEntry[];
}> {
  const form = new FormData();
  const metadata = payload.items.map((item) => ({
    title: item.title,
    fileName: item.fileName,
    sizeBytes: item.sizeBytes,
    mimeType: item.mimeType,
    ...(item.rawTextContent ? { rawTextContent: item.rawTextContent } : {}),
  }));

  for (const item of payload.items) {
    if (item.file) form.append('files', item.file, item.file.name);
  }
  form.append('items', jsonBody(metadata));
  form.append('folderId', payload.folderId);
  form.append('accessScope', payload.accessScope);
  form.append('tags', jsonBody(payload.tags));
  form.append('description', payload.description);

  return request<{ documents: DocumentRecord[]; activities: ActivityEntry[] }>('/documents', {
    method: 'POST',
    body: form,
  });
}

export function saveAccess(
  docId: string,
  scope: AccessScope,
  grants: ShareGrant[]
): Promise<{ document: DocumentRecord; activity: ActivityEntry }> {
  return request<{ document: DocumentRecord; activity: ActivityEntry }>(
    `/documents/${encodeURIComponent(docId)}/access`,
    {
      method: 'PATCH',
      body: jsonBody({
        accessScope: scope,
        grants: grants.map((grant) => ({
          userId: grant.userId,
          permission: grant.permission,
        })),
      }),
    }
  );
}

export function saveOrganize(
  docId: string,
  updates: { title: string; folderId: string; tags: string[]; description: string }
): Promise<{ document: DocumentRecord; activity: ActivityEntry }> {
  return request<{ document: DocumentRecord; activity: ActivityEntry }>(
    `/documents/${encodeURIComponent(docId)}/organize`,
    { method: 'PATCH', body: jsonBody(updates) }
  );
}

export function bulkMove(
  docIds: string[],
  folderId: string
): Promise<{ count: number; documents: DocumentRecord[]; activity: ActivityEntry }> {
  return request(`/documents/bulk-move`, {
    method: 'POST',
    body: jsonBody({ docIds, folderId }),
  });
}

export function toggleStar(docId: string): Promise<{ document: DocumentRecord }> {
  return request(`/documents/${encodeURIComponent(docId)}/star`, { method: 'POST' });
}

export function trashDocument(docId: string): Promise<{ document: DocumentRecord }> {
  return request(`/documents/${encodeURIComponent(docId)}/trash`, { method: 'POST' });
}

export function restoreDocument(docId: string): Promise<{ document: DocumentRecord }> {
  return request(`/documents/${encodeURIComponent(docId)}/restore`, { method: 'POST' });
}

export function deletePermanently(docId: string): Promise<void> {
  return request<void>(`/documents/${encodeURIComponent(docId)}`, { method: 'DELETE' });
}

export function bulkTrashOrRestore(docIds: string[], restore: boolean): Promise<{ count: number }> {
  return request(`/documents/bulk-trash`, {
    method: 'POST',
    body: jsonBody({ docIds, restore }),
  });
}

export function bulkDeletePermanently(docIds: string[]): Promise<{ count: number }> {
  return request(`/documents/bulk-delete`, {
    method: 'POST',
    body: jsonBody({ docIds }),
  });
}

export function recordRetrieval(
  docId: string
): Promise<{ document: DocumentRecord; activity: ActivityEntry }> {
  return request<{ document: DocumentRecord; activity: ActivityEntry }>(
    `/documents/${encodeURIComponent(docId)}/retrieve`,
    { method: 'POST' }
  );
}

export function createFolder(folder: {
  id: string;
  name: string;
  department: string;
  description: string;
}): Promise<{ folder: FolderItem; activity: ActivityEntry }> {
  return request<{ folder: FolderItem; activity: ActivityEntry }>('/folders', {
    method: 'POST',
    body: jsonBody(folder),
  });
}

export function addUser(user: {
  id: string;
  fullName: string;
  email: string;
  department: string;
  role: UserRole;
  workstationId: string;
}): Promise<{ user: UserAccount; activity: ActivityEntry }> {
  return request<{ user: UserAccount; activity: ActivityEntry }>('/users', {
    method: 'POST',
    body: jsonBody(user),
  });
}

export function updateUser(
  userId: string,
  updates: { role?: UserRole; status?: 'Active' | 'Suspended' }
): Promise<{ user: UserAccount; activity: ActivityEntry }> {
  return request<{ user: UserAccount; activity: ActivityEntry }>(
    `/users/${encodeURIComponent(userId)}`,
    { method: 'PATCH', body: jsonBody(updates) }
  );
}

export function documentFileUrl(docId: string, token: string | null, download = false): string {
  const params = new URLSearchParams();
  if (token) params.set('token', token);
  if (download) params.set('download', '1');
  const query = params.toString();
  return `${API_BASE}/documents/${encodeURIComponent(docId)}/file${query ? `?${query}` : ''}`;
}
