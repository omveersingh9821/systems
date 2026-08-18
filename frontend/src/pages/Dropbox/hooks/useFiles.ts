import { useState, useEffect, useCallback, useRef } from 'react';
import { files as filesApi } from '../../../services/dropboxApi';
import type { FileRecord } from '../../../types/dropbox';

export function useFiles() {
  const [fileList, setFileList] = useState<FileRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Abort controller so a stale in-flight request doesn't overwrite a newer one
  const abortRef = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    // Cancel any previous in-flight load
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);
    try {
      const data = await filesApi.list();
      if (!controller.signal.aborted) {
        setFileList(data);
      }
    } catch (e: any) {
      if (!controller.signal.aborted) {
        setError(e.message || 'Failed to load files');
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  // Initial load
  useEffect(() => { load(); }, [load]);

  // Auto-refresh when window regains focus
  useEffect(() => {
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [load]);

  const deleteFile = useCallback(async (id: string) => {
    await filesApi.delete(id);
    setFileList(prev => prev.filter(f => f.id !== id));
  }, []);

  const renameFile = useCallback(async (id: string, name: string) => {
    const updated = await filesApi.rename(id, name);
    setFileList(prev => prev.map(f => f.id === id ? updated : f));
  }, []);

  return {
    fileList,
    loading,
    error,
    deleteFile,
    renameFile,
    refresh: load,
  };
}
