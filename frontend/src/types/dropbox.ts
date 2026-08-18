export type FileStatus =
  | 'PENDING'
  | 'UPLOADING'
  | 'PAUSED'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export interface FileRecord {
  id: string;
  userId: string;
  folderId: string | null;
  name: string;
  size: number;
  mimeType: string;
  storageKey: string;
  status: FileStatus;
  uploadId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FolderRecord {
  id: string;
  userId: string;
  name: string;
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UploadInitiateResponse {
  type: 'single' | 'multipart';
  fileId: string;
  uploadId: string;
  storageKey: string;
  // Single upload
  uploadUrl?: string;
  // Multipart upload
  s3UploadId?: string;
  chunkSize?: number;
  totalChunks?: number;
  partUrls?: string[];
}

export interface UploadPart {
  PartNumber: number;
  ETag: string;
}

export interface ActiveUpload {
  fileId: string;
  fileName: string;
  fileSize: number;
  uploadedBytes: number;
  status: FileStatus;
  type: 'single' | 'multipart';
  // Multipart state
  s3UploadId?: string;
  storageKey?: string;
  chunkSize?: number;
  totalChunks?: number;
  completedParts: UploadPart[];
  currentChunk?: number;
  speed?: number;
  startTime?: number;
  bytesAtLastCheck?: number;
  lastCheckTime?: number;
}
