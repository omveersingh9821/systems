import { useEffect, useState, useRef } from 'react';
import { HardDrive, Upload, FileText, Trash2, Loader2, CheckCircle, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { genaiApi, IngestResponse } from '../../../services/genaiApi';

// ── Types ─────────────────────────────────────────────────────────────────────

type InternalTab = 'documents' | 'upload';

interface IngestedDoc {
  document_id: string;
  filename: string;
  chunks_created?: number;
  object_key: string;
  file_size: number;
  last_modified: string | null;
}

interface UploadState {
  status: 'idle' | 'uploading' | 'success' | 'error';
  message: string;
}

// ── Upload tab ────────────────────────────────────────────────────────────────

function UploadPanel({
  onIngested,
}: {
  onIngested: (doc: IngestedDoc) => void;
}) {
  const [upload, setUpload] = useState<UploadState>({ status: 'idle', message: '' });
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const ingest = async (file: File) => {
    setUpload({ status: 'uploading', message: `Ingesting ${file.name}…` });
    try {
      const result: IngestResponse = await genaiApi.ingestDocument(file);
      onIngested({
        document_id: result.document_id,
        filename: result.filename,
        chunks_created: result.chunks_created,
        object_key: result.object_key,
        file_size: file.size,
        last_modified: new Date().toISOString(),
      });
      setUpload({
        status: 'success',
        message: `${result.filename} ingested — ${result.chunks_created} chunks created`,
      });
      setTimeout(() => setUpload({ status: 'idle', message: '' }), 3500);
    } catch {
      setUpload({
        status: 'error',
        message: 'Ingestion failed. Check that the GenAI service is running.',
      });
      setTimeout(() => setUpload({ status: 'idle', message: '' }), 4000);
    }
  };

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0 || upload.status === 'uploading') return;
    ingest(files[0]);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  return (
    <div className="space-y-4">
      {/* Drop zone */}
      <div
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => upload.status !== 'uploading' && fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-xl p-12 text-center cursor-pointer transition-colors ${
          dragging
            ? 'border-blue-500/60 bg-blue-600/10'
            : upload.status === 'uploading'
            ? 'border-gray-700 cursor-wait opacity-60'
            : 'border-gray-700 hover:border-gray-600 hover:bg-gray-800/30'
        }`}
      >
        {upload.status === 'uploading' ? (
          <Loader2 size={30} className="text-blue-400 mx-auto mb-3 animate-spin" />
        ) : (
          <Upload size={30} className="text-gray-600 mx-auto mb-3" />
        )}
        <p className="text-sm text-gray-400 mb-1">
          {upload.status === 'uploading' ? 'Ingesting…' : 'Drop a file or click to upload'}
        </p>
        <p className="text-xs text-gray-600">Supported: .txt, .md, .pdf</p>
        <input
          ref={fileInputRef}
          type="file"
          accept=".txt,.md,.markdown,.pdf"
          className="hidden"
          onChange={e => handleFiles(e.target.files)}
        />
      </div>

      {/* Status banner */}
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

      <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 text-xs text-gray-500 space-y-1.5">
        <p className="font-semibold text-gray-400">What happens after upload?</p>
        <p>1. File is parsed into plain text</p>
        <p>2. Text is split into 512-character chunks with 64-char overlap</p>
        <p>3. Each chunk is embedded using <code className="font-mono text-blue-400">text-embedding-3-small</code></p>
        <p>4. Vectors are stored in <span className="text-blue-400">Pinecone</span> for semantic search</p>
        <p>5. Chat will now find relevant chunks when you ask questions</p>
      </div>
    </div>
  );
}

// ── Documents tab ─────────────────────────────────────────────────────────────

function DocumentsPanel({ docs, onDelete }: {
  docs: IngestedDoc[];
  onDelete: (id: string) => Promise<void>;
}) {
  const [deleting, setDeleting] = useState<string | null>(null);
  const navigate = useNavigate();

  const handleDelete = async (id: string) => {
    setDeleting(id);
    try {
      await onDelete(id);
    } finally {
      setDeleting(null);
    }
  };

  if (docs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <HardDrive size={32} className="text-gray-700 mb-3" />
        <p className="text-sm text-gray-500">No documents ingested yet.</p>
        <p className="text-xs text-gray-600 mt-1">Switch to the Upload tab to add files.</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {docs.map(doc => (
        <div
          key={doc.document_id}
          onClick={() => navigate(`/genai/knowledge-base/${doc.document_id}`)}
          className="flex cursor-pointer items-center gap-3 p-3.5 bg-gray-900 border border-gray-800 rounded-xl hover:border-blue-500/30"
        >
          <FileText size={15} className="text-blue-400 flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm text-gray-200 truncate">{doc.filename}</p>
            <p className="text-[11px] text-gray-500">
              {doc.chunks_created != null ? `${doc.chunks_created} chunks in Pinecone · ` : ''}
              {(doc.file_size / 1024).toFixed(1)} KB in S3
              {doc.last_modified ? ` · ${new Date(doc.last_modified).toLocaleString()}` : ''}
            </p>
            <p className="mt-0.5 truncate font-mono text-[10px] text-gray-700">{doc.object_key}</p>
          </div>
          <button
            onClick={event => { event.stopPropagation(); handleDelete(doc.document_id); }}
            disabled={deleting === doc.document_id}
            className="p-1.5 rounded-lg hover:bg-gray-800 text-gray-600 hover:text-rose-400 transition-colors"
            title="Remove from knowledge base"
          >
            {deleting === doc.document_id
              ? <Loader2 size={14} className="animate-spin" />
              : <Trash2 size={14} />
            }
          </button>
        </div>
      ))}
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────

export default function KnowledgeBaseTab() {
  const [activeTab, setActiveTab] = useState<InternalTab>('documents');
  const [docs, setDocs] = useState<IngestedDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;
    genaiApi.listDocuments()
      .then(result => {
        if (active) setDocs(result.documents);
      })
      .catch(() => {
        if (active) setLoadError('Could not load documents from S3.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const handleIngested = (doc: IngestedDoc) => {
    setDocs(prev => [doc, ...prev]);
    setActiveTab('documents');
  };

  const handleDelete = async (id: string) => {
    await genaiApi.deleteDocument(id);
    setDocs(prev => prev.filter(d => d.document_id !== id));
  };

  const tabs: { id: InternalTab; label: string; icon: React.ElementType }[] = [
    { id: 'documents', label: 'Documents', icon: FileText },
    { id: 'upload',    label: 'Upload',    icon: Upload   },
  ];

  return (
    <>
      {/* Header */}
      <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-800 flex-shrink-0">
        <div className="w-8 h-8 rounded-lg bg-blue-600/20 flex items-center justify-center">
          <HardDrive size={16} className="text-blue-400" />
        </div>
        <div>
          <h1 className="text-sm font-semibold text-gray-200">Knowledge Base</h1>
          <p className="text-xs text-gray-500">
            {docs.length} document{docs.length !== 1 ? 's' : ''} ingested
          </p>
        </div>
      </div>

      {/* Internal tabs */}
      <div className="flex border-b border-gray-800 px-6 flex-shrink-0">
        {tabs.map(tab => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-3 text-sm border-b-2 transition-colors -mb-px ${
                activeTab === tab.id
                  ? 'border-blue-500 text-blue-400'
                  : 'border-transparent text-gray-500 hover:text-gray-300'
              }`}
            >
              <Icon size={14} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto p-6">
        {loading && (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-gray-500">
            <Loader2 size={16} className="animate-spin" /> Loading documents from S3…
          </div>
        )}
        {loadError && !loading && (
          <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-400">
            {loadError}
          </div>
        )}
        {activeTab === 'documents' && !loading && (
          <DocumentsPanel docs={docs} onDelete={handleDelete} />
        )}
        {activeTab === 'upload' && (
          <UploadPanel onIngested={handleIngested} />
        )}
      </div>
    </>
  );
}
