import { useState, useCallback, useRef } from 'react';
import { uploads as uploadsApi } from '../../../services/dropboxApi';
import type { ActiveUpload, UploadPart } from '../../../types/dropbox';

const STORAGE_KEY = 'dropbox_upload_state';

function saveUploadState(uploads: Record<string, ActiveUpload>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(uploads));
  } catch {}
}

function loadUploadState(): Record<string, ActiveUpload> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function useUpload(onFileComplete: () => void) {
  const [activeUploads, setActiveUploads] = useState<Record<string, ActiveUpload>>(loadUploadState);
  const abortControllers = useRef<Record<string, AbortController>>({});
  const pausedRef = useRef<Record<string, boolean>>({});

  const updateUpload = useCallback((fileId: string, updates: Partial<ActiveUpload>) => {
    setActiveUploads(prev => {
      const updated = { ...prev, [fileId]: { ...prev[fileId], ...updates } };
      saveUploadState(updated);
      return updated;
    });
  }, []);

  const removeUpload = useCallback((fileId: string) => {
    setActiveUploads(prev => {
      const { [fileId]: _, ...rest } = prev;
      saveUploadState(rest);
      return rest;
    });
    delete abortControllers.current[fileId];
    delete pausedRef.current[fileId];
  }, []);

  const uploadSingleFile = useCallback(async (
    fileId: string,
    file: File,
    uploadUrl: string
  ) => {
    const controller = new AbortController();
    abortControllers.current[fileId] = controller;

    const startTime = Date.now();
    updateUpload(fileId, { startTime, bytesAtLastCheck: 0, lastCheckTime: startTime });

    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', uploadUrl);
      xhr.setRequestHeader('Content-Type', file.type);

      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable) {
          const now = Date.now();
          setActiveUploads(prev => {
            const upload = prev[fileId];
            if (!upload) return prev;
            const elapsed = (now - (upload.lastCheckTime || startTime)) / 1000;
            const bytesDiff = e.loaded - (upload.bytesAtLastCheck || 0);
            const speed = elapsed > 0 ? bytesDiff / elapsed : 0;
            const updated = {
              ...prev,
              [fileId]: {
                ...upload,
                uploadedBytes: e.loaded,
                speed,
                bytesAtLastCheck: e.loaded,
                lastCheckTime: now,
              },
            };
            saveUploadState(updated);
            return updated;
          });
        }
      });

      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve();
        else reject(new Error(`Upload failed: ${xhr.status}`));
      });
      xhr.addEventListener('error', () => reject(new Error('Network error')));
      controller.signal.addEventListener('abort', () => { xhr.abort(); reject(new Error('Aborted')); });

      xhr.send(file);
    });
  }, [updateUpload]);

  const uploadChunk = useCallback(async (
    partUrl: string,
    chunk: Blob,
    signal: AbortSignal
  ): Promise<string> => {
    const response = await fetch(partUrl, {
      method: 'PUT',
      body: chunk,
      signal,
    });
    if (!response.ok) throw new Error(`Chunk upload failed: ${response.status}`);
    const etag = response.headers.get('ETag') || response.headers.get('etag') || '';
    return etag.replace(/"/g, '');
  }, []);

  const uploadMultipart = useCallback(async (
    fileId: string,
    file: File,
    s3UploadId: string,
    storageKey: string,
    chunkSize: number,
    totalChunks: number,
    partUrls: string[],
    startingCompletedParts: UploadPart[] = [],
    remainingPartNumbers?: number[]
  ) => {
    const controller = new AbortController();
    abortControllers.current[fileId] = controller;
    pausedRef.current[fileId] = false;

    const completedParts: UploadPart[] = [...startingCompletedParts];
    const startTime = Date.now();
    updateUpload(fileId, { startTime, completedParts });

    // Determine which parts to upload
    const completedPartNumbers = new Set(completedParts.map(p => p.PartNumber));
    const partsToUpload = remainingPartNumbers
      ? remainingPartNumbers.map((num, i) => ({ partNumber: num, url: partUrls[i] }))
      : Array.from({ length: totalChunks }, (_, i) => ({ partNumber: i + 1, url: partUrls[i] }))
          .filter(p => !completedPartNumbers.has(p.partNumber));

    let bytesUploaded = completedParts.reduce((sum, _p) => sum + chunkSize, 0);

    try {
      for (const { partNumber, url } of partsToUpload) {
        if (pausedRef.current[fileId]) {
          await uploadsApi.pause(fileId, completedParts);
          updateUpload(fileId, { status: 'PAUSED', completedParts });
          return;
        }

        const start = (partNumber - 1) * chunkSize;
        const end = Math.min(start + chunkSize, file.size);
        const chunk = file.slice(start, end);
        const chunkActualSize = end - start;

        // Retry logic
        let etag: string | null = null;
        let attempts = 0;
        while (attempts < 3 && !etag) {
          try {
            etag = await uploadChunk(url, chunk, controller.signal);
          } catch (err: any) {
            if (err.name === 'AbortError') throw err;
            attempts++;
            if (attempts >= 3) throw err;
            await new Promise(r => setTimeout(r, 1000 * attempts));
          }
        }

        completedParts.push({ PartNumber: partNumber, ETag: etag! });
        bytesUploaded += chunkActualSize;

        const now = Date.now();
        const elapsed = (now - startTime) / 1000;
        const speed = elapsed > 0 ? bytesUploaded / elapsed : 0;

        updateUpload(fileId, {
          uploadedBytes: bytesUploaded,
          completedParts: [...completedParts],
          currentChunk: partNumber,
          speed,
          lastCheckTime: now,
          bytesAtLastCheck: bytesUploaded,
        });
      }
    } catch (err: any) {
      // Abort fired mid-chunk — check if it was a pause or a cancel
      if (err.name === 'AbortError' && pausedRef.current[fileId]) {
        await uploadsApi.pause(fileId, completedParts);
        updateUpload(fileId, { status: 'PAUSED', completedParts });
        return;
      }
      throw err; // re-throw so startUpload / resumeUpload can handle cancel/fail
    }

    // All parts uploaded
    await uploadsApi.completeMultipart(fileId, completedParts);
    updateUpload(fileId, { status: 'COMPLETED', uploadedBytes: file.size });
    onFileComplete();
    setTimeout(() => removeUpload(fileId), 3000);
  }, [uploadChunk, updateUpload, removeUpload, onFileComplete]);

  const startUpload = useCallback(async (file: File) => {
    const mimeType = file.type || 'application/octet-stream';

    const initData = await uploadsApi.initiate({
      name: file.name,
      size: file.size,
      mimeType,
    });

    const upload: ActiveUpload = {
      fileId: initData.fileId,
      fileName: file.name,
      fileSize: file.size,
      uploadedBytes: 0,
      status: 'UPLOADING',
      type: initData.type,
      s3UploadId: initData.s3UploadId,
      storageKey: initData.storageKey,
      chunkSize: initData.chunkSize,
      totalChunks: initData.totalChunks,
      completedParts: [],
    };

    setActiveUploads(prev => {
      const updated = { ...prev, [initData.fileId]: upload };
      saveUploadState(updated);
      return updated;
    });

    if (initData.type === 'single') {
      try {
        await uploadSingleFile(initData.fileId, file, initData.uploadUrl!);
        await uploadsApi.completeSingle(initData.fileId);
        updateUpload(initData.fileId, { status: 'COMPLETED', uploadedBytes: file.size });
        onFileComplete();
        setTimeout(() => removeUpload(initData.fileId), 3000);
      } catch (err: any) {
        if (err.message !== 'Aborted') {
          updateUpload(initData.fileId, { status: 'FAILED' });
        }
      }
    } else {
      try {
        await uploadMultipart(
          initData.fileId,
          file,
          initData.s3UploadId!,
          initData.storageKey!,
          initData.chunkSize!,
          initData.totalChunks!,
          initData.partUrls!
        );
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          updateUpload(initData.fileId, { status: 'FAILED' });
        }
      }
    }

    return initData.fileId;
  }, [uploadSingleFile, uploadMultipart, updateUpload, removeUpload, onFileComplete]);

  const pauseUpload = useCallback(async (fileId: string) => {
    pausedRef.current[fileId] = true;
    abortControllers.current[fileId]?.abort();
    // For single-type uploads the abort doesn't go through the multipart
    // pause path, so we explicitly mark the upload as PAUSED here.
    updateUpload(fileId, { status: 'PAUSED' });
  }, [updateUpload]);

  const resumeUpload = useCallback(async (fileId: string, file: File) => {
    const resumeData = await uploadsApi.resume(fileId);
    updateUpload(fileId, { status: 'UPLOADING' });

    try {
      await uploadMultipart(
        fileId,
        file,
        resumeData.s3UploadId,
        resumeData.storageKey,
        resumeData.chunkSize,
        resumeData.totalChunks,
        resumeData.partUrls,
        resumeData.completedParts,
        resumeData.remainingParts
      );
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        updateUpload(fileId, { status: 'FAILED' });
      }
    }
  }, [uploadMultipart, updateUpload]);

  const cancelUpload = useCallback(async (fileId: string) => {
    abortControllers.current[fileId]?.abort();
    await uploadsApi.abort(fileId).catch(() => {});
    removeUpload(fileId);
  }, [removeUpload]);

  return {
    activeUploads,
    startUpload,
    pauseUpload,
    resumeUpload,
    cancelUpload,
  };
}
