import { useEffect, useState } from 'react';
import axios from 'axios';
import { DocumentChunkDetail, genaiApi } from '../../../../services/genaiApi';

export function useDocumentChunks(documentId: string, page: number) {
  const [data, setData] = useState<DocumentChunkDetail>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    genaiApi.getDocumentChunks(documentId, page, 20).then(result => { if (active) setData(result); }).catch(error => {
      if (!active) return;
      if (axios.isAxiosError(error) && error.response?.status === 403) setError("You don't have permission to view this document.");
      else if (axios.isAxiosError(error) && error.response?.status === 404) setError('Document not found.');
      else setError('Something went wrong while loading the document.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [documentId, page]);
  return { data, loading, error };
}
