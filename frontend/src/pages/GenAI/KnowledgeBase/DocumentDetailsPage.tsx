import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, FileText, Loader2, AlertTriangle } from 'lucide-react';
import Pagination from '../../../components/Pagination';
import { useDocumentChunks } from './hooks/useDocumentChunks';

export default function DocumentDetailsPage({ documentId }: { documentId: string }) {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const { data, loading, error } = useDocumentChunks(documentId, page);
  if (loading) return <div className="flex h-full items-center justify-center gap-2 text-sm text-gray-500"><Loader2 size={18} className="animate-spin"/> Loading document chunks…</div>;
  if (error || !data) return <div className="flex h-full flex-col items-center justify-center"><AlertTriangle className="text-rose-400"/><p className="mt-3 text-sm text-gray-400">{error}</p><button onClick={() => navigate('/genai/knowledge-base')} className="mt-4 text-xs text-blue-400">Back to Knowledge Base</button></div>;
  return <div className="h-full overflow-y-auto p-6"><div className="mx-auto max-w-5xl space-y-6">
    <button onClick={() => navigate('/genai/knowledge-base')} className="flex items-center gap-2 text-xs text-gray-500 hover:text-gray-300"><ArrowLeft size={13}/> Generative AI / Knowledge Base / {data.filename}</button>
    <div className="flex items-start justify-between rounded-xl border border-gray-800 bg-gray-900 p-5"><div className="flex gap-3"><div className="rounded-lg bg-blue-500/10 p-2"><FileText className="text-blue-400" size={20}/></div><div><h1 className="text-lg font-semibold text-gray-100">{data.filename}</h1><p className="mt-1 text-xs text-gray-500">{data.content_type} · {(data.file_size / 1024 / 1024).toFixed(2)} MB · {new Date(data.created_at).toLocaleString()}</p></div></div><div className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${data.status === 'PROCESSED' ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400' : data.status === 'FAILED' ? 'border-rose-500/30 bg-rose-500/10 text-rose-400' : 'border-amber-500/30 bg-amber-500/10 text-amber-400'}`}>{data.status === 'PROCESSED' ? <CheckCircle2 size={14}/> : data.status === 'FAILED' ? <AlertTriangle size={14}/> : <Loader2 size={14} className="animate-spin"/>}{data.status === 'PROCESSED' ? 'Chunks available' : data.status === 'FAILED' ? 'Processing failed' : 'Document is being processed…'}</div></div>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[['Chunks', data.chunks.total], ['Avg Tokens', Math.round(data.chunks.average_tokens)], ['Chunk Size', data.chunks.chunk_size], ['Overlap', data.chunks.chunk_overlap]].map(([label,value]) => <div key={label} className="rounded-xl border border-gray-800 bg-gray-900 p-4"><p className="text-[10px] uppercase tracking-wider text-gray-600">{label}</p><p className="mt-1 text-xl font-semibold text-gray-200">{value}</p></div>)}</div>
    {data.processing_error && <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-4 text-sm text-rose-300">Processing failed. Please retry later.</div>}
    <div className="space-y-3">{data.chunks.items.map(chunk => <article key={chunk.chunk_id} className="rounded-xl border border-gray-800 bg-gray-900 p-5"><div className="flex justify-between"><h2 className="text-xs font-semibold text-blue-400">Chunk #{chunk.chunk_index + 1}</h2><span className="text-[10px] text-gray-500">{chunk.token_count} tokens</span></div><p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-gray-300">{chunk.text}</p><div className="mt-4 flex flex-wrap gap-2 border-t border-gray-800 pt-3 text-[10px] text-gray-600">{Object.entries(chunk.metadata).filter(([key]) => !['document_id','filename','content_type'].includes(key)).map(([key,value]) => <span key={key}>{key}: {String(value)}</span>)}<span>offsets {chunk.start_offset}–{chunk.end_offset}</span></div></article>)}</div>
    {data.chunks.total > 0 && <Pagination total={data.chunks.total} page={page} pageSize={data.chunks.page_size} onChange={setPage}/>} 
  </div></div>;
}
