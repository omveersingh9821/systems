import { useState, useRef } from 'react';
import { Upload, FileText, Trash2, Loader2, CheckCircle, AlertCircle } from 'lucide-react';
import { genaiApi, IngestResponse } from '../../../services/genaiApi';

interface IngestedDoc {
  document_id: string;
  filename: string;
  chunks_created: number;
}

interface UploadState {
  status: 'idle' | 'uploading' | 'success' | 'error';
  message: string;
}

export default function DocumentsTab() {
  const [docs, setDocs] = useState<IngestedDoc[]>([]);
  const [upload, setUpload] = useState<UploadState>({ status: 'idle', message: '' });
  const [deleting, setDeleting] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const ingest = async (file: File) => {
    setUpload({ status: 'uploading', message: `Ingesting ${file.name}...` });
    try {
      const result: IngestResponse = await genaiApi.ingestDocument(file);
      setDocs(prev => [
        ...prev,
        {
          document_id: result.document_id,
          filename: result.filename,
          chunks_created: result.chunks_created,
        },
      ]);
      setUpload({ status: 'success', message: `${result.filename} ingested — ${result.chunks_created} chunks` });
      setTimeout(() => setUpload({ status: 'idle', message: '' }), 3000);
    } catch {
      setUpload({ status: 'error', message: 'Ingestion failed. Is the GenAI service running?' });
      setTimeout(() => setUpload({ status: 'idle', message: '' }), 4000);
    }
  };

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    ingest(files[0]);
  };

  const handleDelete = async (documentId: string) => {
    setDeleting(documentId);
    try {
      await genaiApi.deleteDocument(documentId);
      setDocs(prev => prev.filter(d => d.document_id !== documentId));
    } finally {
      setDeleting(null);
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  return (
    <>
      {/* Header */}
      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-800 flex-shrink-0">
        <div className="w-8 h-8 rounded-lg bg-blue-600/20 flex items-center justify-center">
          <FileText size={16} className="text-blue-400" />
        </div>
        <div>
          <h1 className="text-sm font-semibold text-gray-200">Documents</h1>
          <p className="text-xs text-gray-500">Upload files to make them searchable in chat</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">

        {/* Drop zone */}
        <div
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors ${
            dragging
              ? 'border-blue-500/60 bg-blue-600/10'
              : 'border-gray-700 hover:border-gray-600 hover:bg-gray-800/30'
          }`}
        >
          <Upload size={28} className="text-gray-600 mx-auto mb-3" />
          <p className="text-sm text-gray-400 mb-1">Drop a file or click to upload</p>
          <p className="text-xs text-gray-600">Supported: .txt, .md, .pdf</p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.markdown,.pdf"
            className="hidden"
            onChange={e => handleFiles(e.target.files)}
          />
        </div>

        {/* Upload status */}
        {upload.status !== 'idle' && (
          <div
            className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-sm ${
              upload.status === 'uploading'
                ? 'border-gray-700 bg-gray-800/60 text-gray-400'
                : upload.status === 'success'
                ? 'border-emerald-500/30 bg-emerald-600/10 text-emerald-400'
                : 'border-rose-500/30 bg-rose-600/10 text-rose-400'
            }`}
          >
            {upload.status === 'uploading' && <Loader2 size={15} className="animate-spin flex-shrink-0" />}
            {upload.status === 'success'   && <CheckCircle size={15} className="flex-shrink-0" />}
            {upload.status === 'error'     && <AlertCircle size={15} className="flex-shrink-0" />}
            {upload.message}
          </div>
        )}

        {/* Document list */}
        {docs.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
              Ingested ({docs.length})
            </p>
            <div className="space-y-2">
              {docs.map(doc => (
                <div
                  key={doc.document_id}
                  className="flex items-center gap-3 p-3 bg-gray-900 border border-gray-800 rounded-xl"
                >
                  <FileText size={14} className="text-blue-400 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-200 truncate">{doc.filename}</p>
                    <p className="text-[11px] text-gray-500">{doc.chunks_created} chunks</p>
                  </div>
                  <button
                    onClick={() => handleDelete(doc.document_id)}
                    disabled={deleting === doc.document_id}
                    className="p-1.5 rounded-lg hover:bg-gray-800 text-gray-600 hover:text-rose-400 transition-colors"
                    title="Remove from vector store"
                  >
                    {deleting === doc.document_id
                      ? <Loader2 size={13} className="animate-spin" />
                      : <Trash2 size={13} />
                    }
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {docs.length === 0 && upload.status === 'idle' && (
          <p className="text-center text-xs text-gray-600 pt-4">
            No documents ingested yet. Upload a file above to get started.
          </p>
        )}
      </div>
    </>
  );
}
