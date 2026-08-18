import { useState, useRef, useEffect, useMemo } from 'react';
import Pagination from '../../../components/Pagination';
import { createPortal } from 'react-dom';
import ConfirmDialog from './ConfirmDialog';
import {
  Pause, Play, X, Trash2, Loader2, CheckCircle2,
  XCircle, Clock, PauseCircle, AlertCircle,
  File, Image, Video, Music, FileText, Archive, Upload,
} from 'lucide-react';
import type { ActiveUpload } from '../../../types/dropbox';
import { usePermissions } from '../../../contexts/PermissionContext';

// ── helpers ───────────────────────────────────────────────────────────────────

function formatBytes(bytes: number): string {
  if (!bytes || bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatSpeed(bps: number): string {
  if (bps >= 1024 * 1024) return `${(bps / (1024 * 1024)).toFixed(1)} MB/s`;
  return `${(bps / 1024).toFixed(0)} KB/s`;
}

function formatEta(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) return '—';
  if (seconds < 60) return `${Math.ceil(seconds)}s`;
  const m = Math.floor(seconds / 60);
  const s = Math.ceil(seconds % 60);
  return `${m}m ${s}s`;
}

function getFileIcon(fileName: string) {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  if (['jpg','jpeg','png','gif','webp','svg','avif'].includes(ext)) return Image;
  if (['mp4','mov','avi','mkv','webm'].includes(ext)) return Video;
  if (['mp3','wav','flac','aac','ogg'].includes(ext)) return Music;
  if (['pdf','doc','docx','txt','md','xls','xlsx','ppt','pptx'].includes(ext)) return FileText;
  if (['zip','tar','gz','rar','7z'].includes(ext)) return Archive;
  return File;
}

// ── tooltip (portal) ──────────────────────────────────────────────────────────

function TruncateTooltip({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  const onEnter = () => {
    if (!ref.current) return;
    if (ref.current.scrollWidth <= ref.current.clientWidth) return;
    const r = ref.current.getBoundingClientRect();
    setPos({ x: r.left, y: r.bottom + window.scrollY + 6 });
  };

  useEffect(() => {
    if (!pos) return;
    const hide = () => setPos(null);
    window.addEventListener('scroll', hide, true);
    return () => window.removeEventListener('scroll', hide, true);
  }, [pos]);

  return (
    <span className={`relative min-w-0 block ${className ?? ''}`}>
      <span ref={ref} className="truncate block" onMouseEnter={onEnter} onMouseLeave={() => setPos(null)}>
        {text}
      </span>
      {pos && createPortal(
        <span style={{ top: pos.y, left: pos.x }}
          className="fixed z-[9999] pointer-events-none whitespace-nowrap rounded-lg bg-gray-800 border border-gray-700 px-2.5 py-1.5 text-xs text-gray-200 shadow-2xl">
          {text}
        </span>,
        document.body
      )}
    </span>
  );
}

// ── status badge ──────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  const cfg: Record<string, { icon: React.ElementType; cls: string; label: string }> = {
    COMPLETED:  { icon: CheckCircle2, cls: 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20', label: 'Completed' },
    UPLOADING:  { icon: Loader2,      cls: 'text-blue-400 bg-blue-400/10 border-blue-400/20',         label: 'Uploading' },
    PAUSED:     { icon: PauseCircle,  cls: 'text-yellow-400 bg-yellow-400/10 border-yellow-400/20',   label: 'Paused'    },
    FAILED:     { icon: XCircle,      cls: 'text-red-400 bg-red-400/10 border-red-400/20',            label: 'Failed'    },
    PENDING:    { icon: Clock,        cls: 'text-gray-400 bg-gray-400/10 border-gray-400/20',         label: 'Pending'   },
    CANCELLED:  { icon: AlertCircle,  cls: 'text-gray-500 bg-gray-500/10 border-gray-500/20',         label: 'Cancelled' },
  };
  const c = cfg[status] || cfg.PENDING;
  const Icon = c.icon;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-medium ${c.cls}`}>
      <Icon size={11} className={status === 'UPLOADING' ? 'animate-spin' : ''} />
      {c.label}
    </span>
  );
}

// ── main ──────────────────────────────────────────────────────────────────────

interface UploadsViewProps {
  activeUploads: Record<string, ActiveUpload>;
  fileRefs: Map<string, File>;
  onPause:  (id: string) => void;
  onResume: (id: string, file: File) => void;
  onCancel: (id: string) => Promise<void>;
}

const PAGE_SIZE = 10;

export default function UploadsView({
  activeUploads, fileRefs, onPause, onResume, onCancel,
}: UploadsViewProps) {
  const { can } = usePermissions();
  const canPause  = can('dropbox:uploads:pause');
  const canCancel = can('dropbox:uploads:cancel');

  const [cancelling, setCancelling] = useState<Record<string, boolean>>({});
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const uploads = Object.values(activeUploads);
  const pageUploads = useMemo(
    () => uploads.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [uploads, page]  // eslint-disable-line react-hooks/exhaustive-deps
  );
  const confirmUpload = confirmId ? activeUploads[confirmId] : null;

  const handleCancel = async (id: string) => {
    setConfirmId(null);
    setCancelling(p => ({ ...p, [id]: true }));
    await onCancel(id);
    setCancelling(p => { const n = { ...p }; delete n[id]; return n; });
  };

  // ── confirm dialog ───────────────────────────────────────────────────────────
  const isCompletedConfirm = confirmUpload?.status === 'COMPLETED';
  const dialogEl = (
    <ConfirmDialog
      open={!!confirmId}
      title={isCompletedConfirm ? 'Remove upload' : 'Cancel upload'}
      message={
        confirmUpload
          ? isCompletedConfirm
            ? `Remove "${confirmUpload.fileName}" from this list?`
            : `Cancel uploading "${confirmUpload.fileName}"? Progress will be lost.`
          : ''
      }
      confirmLabel={isCompletedConfirm ? 'Remove' : 'Cancel upload'}
      onConfirm={() => confirmId && handleCancel(confirmId)}
      onCancel={() => setConfirmId(null)}
    />
  );

  // ── empty state ─────────────────────────────────────────────────────────────
  if (uploads.length === 0) {
    return (
      <>
        {dialogEl}
        <div className="flex flex-col items-center justify-center h-full py-24 text-center px-6">
          <div className="w-14 h-14 rounded-2xl bg-gray-800 flex items-center justify-center mb-4">
            <Upload size={24} className="text-gray-600" />
          </div>
          <p className="text-gray-400 font-medium mb-1">No active uploads</p>
          <p className="text-gray-600 text-sm">Files you upload will appear here with live progress.</p>
        </div>
      </>
    );
  }

  // ── desktop table ───────────────────────────────────────────────────────────
  return (
    <>
    {dialogEl}
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">
          Uploads
          <span className="ml-2 text-xs font-normal text-gray-600 normal-case tracking-normal">
            {uploads.length} file{uploads.length !== 1 ? 's' : ''}
          </span>
        </h2>
      </div>

      {/* Desktop table */}
      <div className="hidden md:block rounded-xl border border-gray-800 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-800 bg-gray-900/60">
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider w-[180px]">File</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider w-[200px]">Progress</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Size</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Speed</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">ETA</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Type</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
              {(canPause || canCancel) && (
                <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Controls</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800/60">
            {pageUploads.map(upload => {
              const Icon = getFileIcon(upload.fileName);
              const pct = upload.fileSize > 0
                ? Math.min(100, Math.round((upload.uploadedBytes / upload.fileSize) * 100))
                : 0;
              const eta = upload.speed && upload.speed > 0
                ? (upload.fileSize - upload.uploadedBytes) / upload.speed
                : null;
              const isPaused    = upload.status === 'PAUSED';
              const isUploading = upload.status === 'UPLOADING';
              const isCompleted = upload.status === 'COMPLETED';
              const isFailed    = upload.status === 'FAILED';
              const fileRef     = fileRefs.get(upload.fileId);

              return (
                <tr key={upload.fileId} className="hover:bg-gray-800/30 transition-colors">
                  {/* File name */}
                  <td className="px-4 py-3 max-w-[180px]">
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon size={15} className="flex-shrink-0 text-blue-400" />
                      <TruncateTooltip text={upload.fileName} className="text-gray-200 text-xs font-medium flex-1 min-w-0" />
                    </div>
                  </td>

                  {/* Progress bar */}
                  <td className="px-4 py-3 w-[200px]">
                    {isCompleted ? (
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 bg-emerald-500/20 rounded-full">
                          <div className="h-full w-full bg-emerald-500 rounded-full" />
                        </div>
                        <span className="text-[10px] text-emerald-400 flex-shrink-0">100%</span>
                      </div>
                    ) : isFailed ? (
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 bg-red-500/20 rounded-full">
                          <div className="h-full bg-red-500 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="text-[10px] text-red-400 flex-shrink-0">{pct}%</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 bg-gray-700 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${isPaused ? 'bg-yellow-500' : 'bg-blue-500'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-gray-400 flex-shrink-0 w-7 text-right">{pct}%</span>
                      </div>
                    )}
                  </td>

                  {/* Size */}
                  <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">
                    {formatBytes(upload.uploadedBytes)}
                    <span className="text-gray-600"> / {formatBytes(upload.fileSize)}</span>
                  </td>

                  {/* Speed */}
                  <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">
                    {isUploading && upload.speed ? formatSpeed(upload.speed) : <span className="text-gray-600">—</span>}
                  </td>

                  {/* ETA */}
                  <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">
                    {isUploading && eta !== null ? formatEta(eta) : <span className="text-gray-600">—</span>}
                  </td>

                  {/* Type */}
                  <td className="px-4 py-3 text-gray-400 text-xs">
                    {upload.type === 'multipart'
                      ? `Multi (${upload.currentChunk || 0}/${upload.totalChunks})`
                      : 'Single'}
                  </td>

                  {/* Status */}
                  <td className="px-4 py-3">
                    <StatusBadge status={upload.status} />
                  </td>

                  {/* Controls */}
                  {(canPause || canCancel) && (
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {isUploading && canPause && (
                          <button
                            onClick={() => onPause(upload.fileId)}
                            title="Pause"
                            className="p-1.5 rounded-lg text-gray-400 hover:text-yellow-400 hover:bg-yellow-400/10 transition-colors"
                          >
                            <Pause size={14} />
                          </button>
                        )}
                        {isPaused && upload.type === 'multipart' && (
                          <button
                            onClick={() => fileRef && onResume(upload.fileId, fileRef)}
                            title={fileRef ? 'Resume' : 'File reference lost — re-upload to resume'}
                            disabled={!fileRef}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-blue-400 hover:bg-blue-400/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Play size={14} />
                          </button>
                        )}
                        {!isCompleted && canCancel && (
                          <button
                            onClick={() => setConfirmId(upload.fileId)}
                            disabled={cancelling[upload.fileId]}
                            title="Cancel"
                            className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-400/10 transition-colors disabled:opacity-40"
                          >
                            {cancelling[upload.fileId]
                              ? <Loader2 size={14} className="animate-spin" />
                              : <X size={14} />}
                          </button>
                        )}
                        {isCompleted && canCancel && (
                          <button
                            onClick={() => setConfirmId(upload.fileId)}
                            title="Remove"
                            className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-400/10 transition-colors"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        <Pagination total={uploads.length} page={page} pageSize={PAGE_SIZE} onChange={setPage} />
      </div>

      {/* Mobile cards */}
      <div className="md:hidden space-y-3">
        {pageUploads.map(upload => {
          const Icon = getFileIcon(upload.fileName);
          const pct = upload.fileSize > 0
            ? Math.min(100, Math.round((upload.uploadedBytes / upload.fileSize) * 100))
            : 0;
          const eta     = upload.speed && upload.speed > 0 ? (upload.fileSize - upload.uploadedBytes) / upload.speed : null;
          const isPaused    = upload.status === 'PAUSED';
          const isUploading = upload.status === 'UPLOADING';
          const isCompleted = upload.status === 'COMPLETED';
          const fileRef = fileRefs.get(upload.fileId);

          return (
            <div key={upload.fileId} className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-3">
              {/* Top row */}
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-blue-500/10 flex items-center justify-center flex-shrink-0">
                  <Icon size={16} className="text-blue-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-200 truncate">{upload.fileName}</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {formatBytes(upload.uploadedBytes)} / {formatBytes(upload.fileSize)}
                    {isUploading && upload.speed ? ` · ${formatSpeed(upload.speed)}` : ''}
                  </p>
                </div>
                {/* Controls */}
                {(canPause || canCancel) && (
                  <div className="flex items-center gap-1 flex-shrink-0">
                    {isUploading && canPause && (
                      <button onClick={() => onPause(upload.fileId)}
                        className="p-1.5 rounded-lg text-gray-400 hover:text-yellow-400 hover:bg-yellow-400/10 transition-colors">
                        <Pause size={14} />
                      </button>
                    )}
                    {isPaused && upload.type === 'multipart' && (
                      <button
                        onClick={() => fileRef && onResume(upload.fileId, fileRef)}
                        disabled={!fileRef}
                        className="p-1.5 rounded-lg text-gray-400 hover:text-blue-400 hover:bg-blue-400/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
                        <Play size={14} />
                      </button>
                    )}
                    {!isCompleted && canCancel && (
                      <button onClick={() => setConfirmId(upload.fileId)} disabled={cancelling[upload.fileId]}
                        className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-400/10 transition-colors disabled:opacity-40">
                        {cancelling[upload.fileId] ? <Loader2 size={14} className="animate-spin" /> : <X size={14} />}
                      </button>
                    )}
                    {isCompleted && canCancel && (
                      <button onClick={() => setConfirmId(upload.fileId)}
                        className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-400/10 transition-colors">
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Progress bar */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <StatusBadge status={upload.status} />
                  <div className="flex items-center gap-2 text-[10px] text-gray-600">
                    <span>{pct}%</span>
                    {isUploading && eta !== null && <span>ETA {formatEta(eta)}</span>}
                  </div>
                </div>
                <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isCompleted ? 'bg-emerald-500' : isPaused ? 'bg-yellow-500' : 'bg-blue-500'
                    }`}
                    style={{ width: `${isCompleted ? 100 : pct}%` }}
                  />
                </div>
              </div>

              {upload.type === 'multipart' && upload.totalChunks && (
                <p className="text-[10px] text-gray-600">
                  Part {upload.currentChunk || 0} of {upload.totalChunks}
                </p>
              )}
            </div>
          );
        })}
        {uploads.length > PAGE_SIZE && (
          <div className="rounded-xl border border-gray-800 bg-gray-900/40">
            <Pagination total={uploads.length} page={page} pageSize={PAGE_SIZE} onChange={setPage} />
          </div>
        )}
      </div>
    </div>
    </>
  );
}
