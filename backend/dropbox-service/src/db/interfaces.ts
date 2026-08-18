/**
 * Shared model interfaces — provider-agnostic.
 * Every database provider must implement documents that satisfy these shapes.
 */

export type FileStatus =
  | 'PENDING'
  | 'UPLOADING'
  | 'PAUSED'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export interface IFile {
  id: string;
  userId: string;
  folderId: string | null;
  name: string;
  size: number;
  mimeType: string;
  storageKey: string;
  status: FileStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface IFolder {
  id: string;
  userId: string;
  name: string;
  parentId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IUploadSession {
  id: string;
  fileId: string;
  s3UploadId: string;
  storageKey: string;
  totalChunks: number;
  chunkSize: number;
  completedParts: Array<{ PartNumber: number; ETag: string }>;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IUser {
  id: string;
  googleId: string;
  email: string;
  name: string;
  picture: string;
  createdAt: Date;
  updatedAt: Date;
}
