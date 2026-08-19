import { useEffect, useState } from 'react';
import axios from 'axios';
import { DocumentChunkDetail, genaiApi } from '../../../../services/genaiApi';

export interface ChunkFilters { q?: string; min_tokens?: number; max_tokens?: number; min_characters?: number; max_characters?: number }

export function useDocumentChunks(documentId: string, page: number, filters: ChunkFilters = {}) {
  const [data, setData] = useState<DocumentChunkDetail>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    const timer = window.setTimeout(() => genaiApi.getDocumentChunks(documentId, page, 20, filters).then(result => { if (active) setData(result); }).catch(error => {
      if (!active) return;
      if (axios.isAxiosError(error) && error.response?.status === 403) setError("You don't have permission to view this document.");
      else if (axios.isAxiosError(error) && error.response?.status === 404) setError('Document not found.');
      else setError('Something went wrong while loading the document.');
    }).finally(() => { if (active) setLoading(false); }), filters.q ? 250 : 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [documentId, page, filters.q, filters.min_tokens, filters.max_tokens, filters.min_characters, filters.max_characters]);
  return { data, loading, error };
}
