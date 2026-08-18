import { FileModel, UploadSessionModel } from '../db';
import * as s3Service from './s3Service';
import { v4 as uuidv4 } from 'uuid';

const CHUNK_SIZE = 10 * 1024 * 1024; // 10 MB
const MULTIPART_THRESHOLD = 5 * 1024 * 1024; // 5 MB

export function generateStorageKey(userId: string, fileName: string): string {
  const parts = fileName.split('.');
  const ext = parts.length > 1 ? parts.pop() : '';
  const id = uuidv4();
  return ext ? `${userId}/${id}.${ext}` : `${userId}/${id}`;
}

async function assertOwnership(fileId: string, userId: string) {
  const file = await FileModel.findById(fileId);
  if (!file || file.userId !== userId) throw new Error('File not found');
  return file;
}

export async function initiateUpload(params: {
  userId: string;
  name: string;
  size: number;
  mimeType: string;
  folderId?: string;
}) {
  const { userId, name, size, mimeType, folderId } = params;
  const storageKey = generateStorageKey(userId, name);
  const isMultipart = size >= MULTIPART_THRESHOLD;

  const file = await FileModel.create({
    userId,
    name,
    size,
    mimeType,
    storageKey,
    folderId: folderId || null,
    status: 'UPLOADING',
  });

  const fileId = file._id.toString();

  if (isMultipart) {
    const s3UploadId = await s3Service.initiateMultipartUpload(storageKey, mimeType);
    const totalChunks = Math.ceil(size / CHUNK_SIZE);

    await UploadSessionModel.create({
      fileId,
      s3UploadId,
      storageKey,
      totalChunks,
      chunkSize: CHUNK_SIZE,
      completedParts: [],
    });

    const partUrls = await Promise.all(
      Array.from({ length: totalChunks }, (_, i) =>
        s3Service.createPresignedPartUrl(storageKey, s3UploadId, i + 1)
      )
    );

    return {
      type: 'multipart' as const,
      fileId,
      uploadId: fileId,
      s3UploadId,
      storageKey,
      chunkSize: CHUNK_SIZE,
      totalChunks,
      partUrls,
    };
  } else {
    const uploadUrl = await s3Service.createPresignedUploadUrl(storageKey, mimeType);
    return {
      type: 'single' as const,
      fileId,
      uploadId: fileId,
      storageKey,
      uploadUrl,
    };
  }
}

export async function getUploadStatus(fileId: string, userId: string) {
  const file = await assertOwnership(fileId, userId);
  const session = await UploadSessionModel.findOne({ fileId });
  return { file, session };
}

export async function refreshPartUrls(fileId: string, partNumbers: number[], userId: string) {
  await assertOwnership(fileId, userId);
  const session = await UploadSessionModel.findOne({ fileId });
  if (!session) throw new Error('Upload session not found');

  const partUrls = await Promise.all(
    partNumbers.map((n) =>
      s3Service.createPresignedPartUrl(session.storageKey, session.s3UploadId, n)
    )
  );
  return { partUrls };
}

export async function completeMultipartUpload(
  fileId: string,
  parts: Array<{ PartNumber: number; ETag: string }>,
  userId: string
) {
  await assertOwnership(fileId, userId);
  const session = await UploadSessionModel.findOne({ fileId });
  if (!session) throw new Error('Upload session not found');

  await s3Service.completeMultipartUpload(session.storageKey, session.s3UploadId, parts);

  let size: number | undefined;
  try {
    const head = await s3Service.headObject(session.storageKey);
    size = head.ContentLength;
  } catch {}

  await FileModel.findByIdAndUpdate(fileId, {
    status: 'COMPLETED',
    ...(size !== undefined ? { size } : {}),
  });

  await UploadSessionModel.deleteOne({ fileId });
  return FileModel.findById(fileId);
}

export async function completeSingleUpload(fileId: string, userId: string) {
  const file = await assertOwnership(fileId, userId);

  let size: number | undefined;
  try {
    const head = await s3Service.headObject(file.storageKey);
    size = head.ContentLength;
  } catch {}

  return FileModel.findByIdAndUpdate(
    fileId,
    { status: 'COMPLETED', ...(size !== undefined ? { size } : {}) },
    { new: true }
  );
}

export async function abortUpload(fileId: string, userId: string) {
  await assertOwnership(fileId, userId);
  const session = await UploadSessionModel.findOne({ fileId });
  if (session) {
    try {
      await s3Service.abortMultipartUpload(session.storageKey, session.s3UploadId);
    } catch {}
    await UploadSessionModel.deleteOne({ fileId });
  }
  await FileModel.findByIdAndUpdate(fileId, { status: 'CANCELLED' });
}

export async function pauseUpload(
  fileId: string,
  completedParts: Array<{ PartNumber: number; ETag: string }>,
  userId: string
) {
  await assertOwnership(fileId, userId);
  await UploadSessionModel.updateOne({ fileId }, { completedParts });
  await FileModel.findByIdAndUpdate(fileId, { status: 'PAUSED' });
}

export async function resumeUpload(fileId: string, userId: string) {
  await assertOwnership(fileId, userId);
  const session = await UploadSessionModel.findOne({ fileId });
  if (!session) throw new Error('Upload session not found');

  const completedParts = session.completedParts || [];
  const completedPartNumbers = new Set(completedParts.map((p: any) => p.PartNumber));
  const remainingParts = Array.from({ length: session.totalChunks }, (_, i) => i + 1).filter(
    (n) => !completedPartNumbers.has(n)
  );

  const partUrls = await Promise.all(
    remainingParts.map((n) =>
      s3Service.createPresignedPartUrl(session.storageKey, session.s3UploadId, n)
    )
  );

  await FileModel.findByIdAndUpdate(fileId, { status: 'UPLOADING' });

  return {
    s3UploadId: session.s3UploadId,
    storageKey: session.storageKey,
    chunkSize: session.chunkSize,
    totalChunks: session.totalChunks,
    completedParts,
    remainingParts,
    partUrls,
  };
}
