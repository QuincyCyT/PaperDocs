import type { AccessScope } from './dms';

export interface UploadSubmissionItem {
  file?: File;
  title: string;
  fileName: string;
  sizeBytes: number;
  mimeType: string;
  rawTextContent?: string;
}

export interface UploadSubmission {
  items: UploadSubmissionItem[];
  folderId: string;
  accessScope: AccessScope;
  tags: string[];
  description: string;
}
