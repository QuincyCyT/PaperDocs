export type FileCategory =
  'pdf' | 'document' | 'spreadsheet' | 'presentation' | 'image' | 'archive';

export type AccessScope = 'organization' | 'department' | 'restricted';

export type UserRole = 'Administrator' | 'Department Lead' | 'Staff';

export type SharePermission = 'view' | 'organize';

export interface UserAccount {
  id: string;
  fullName: string;
  email: string;
  department: string;
  role: UserRole;
  workstationId: string;
  initials: string;
  status: 'Active' | 'Suspended';
  lastActiveAt: string;
}

/** Server-only representation. Password material never leaves the API. */
export interface StoredUser extends UserAccount {
  passwordSalt: string;
  passwordHash: string;
}

export interface FolderItem {
  id: string;
  name: string;
  department: string;
  description: string;
  createdBy: string;
  createdAt: string;
}

export interface ShareGrant {
  userId: string;
  permission: SharePermission;
  grantedAt: string;
  grantedBy: string;
}

export interface DocumentPreviewSection {
  heading: string;
  body: string;
}

export interface DocumentRecord {
  id: string;
  recordId: string;
  title: string;
  fileName: string;
  extension: string;
  fileCategory: FileCategory;
  mimeType: string;
  sizeBytes: number;
  folderId: string;
  department: string;
  ownerId: string;
  workstationOrigin: string;
  accessScope: AccessScope;
  sharedWith: ShareGrant[];
  tags: string[];
  description: string;
  uploadedAt: string;
  updatedAt: string;
  lastRetrievedAt?: string;
  retrievalCount: number;
  starredBy: string[];
  isTrashed: boolean;
  trashedAt?: string;
  checksum: string;
  storagePath: string;
  hasStoredFile?: boolean;
  rawTextContent?: string;
  previewSections?: DocumentPreviewSection[];
}

export type ActivityAction =
  | 'uploaded'
  | 'retrieved'
  | 'shared'
  | 'organized'
  | 'starred'
  | 'unstarred'
  | 'trashed'
  | 'restored'
  | 'deleted'
  | 'folder_created'
  | 'user_updated';

export interface ActivityEntry {
  id: string;
  timestamp: string;
  actorId: string;
  workstationId: string;
  action: ActivityAction;
  targetName: string;
  recordId?: string;
  details: string;
}

export interface Database {
  schemaVersion: 1;
  users: StoredUser[];
  folders: FolderItem[];
  documents: DocumentRecord[];
  activities: ActivityEntry[];
}

export interface PublicUser extends UserAccount {}

export interface RepositorySnapshot {
  users: PublicUser[];
  folders: FolderItem[];
  documents: DocumentRecord[];
  activities: ActivityEntry[];
  currentUser: PublicUser;
}
