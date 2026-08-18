import { useState, useRef, useEffect, useMemo } from 'react';
import Pagination from '../../../components/Pagination';
import { createPortal } from 'react-dom';
import ConfirmDialog from './ConfirmDialog';
import {
  File, Image, Video, Music, FileText, Archive,
  Download, Trash2, Loader2, CheckCircle2, XCircle,
  Clock, PauseCircle, AlertCircle,
} from 'lucide-react';
import type { FileRecord, ActiveUpload } from '../../../types/dropbox';
import { files as filesApi } from '../../../services/dropboxApi';
import { useAuth } from '../../../context/AuthContext';
import { usePermissions } from '../../../contexts/PermissionContext';

// ── truncation tooltip (portal — not clipped by table overflow) ───────────────

function TruncateTooltip({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  const handleMouseEnter = () => {
    if (!ref.current) return;
    if (ref.current.scrollWidth <= ref.current.clientWidth) return;
    const rect = ref.current.getBoundingClientRect();
    setPos({ x: rect.left, y: rect.bottom + window.scrollY + 6 });
  };

  const handleMouseLeave = () => setPos(null);

  useEffect(() => {
    if (!pos) return;
    const onScroll = () => setPos(null);
    window.addEventListener('scroll', onScroll, true);
    return () => window.removeEventListener('scroll', onScroll, true);
  }, [pos]);

  return (
    <span className={`relative min-w-0 block ${className ?? ''}`}>
      <span
        ref={ref}
        className="truncate block"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        {text}
      </span>
      {pos && createPortal(
        <span
          style={{ top: pos.y, left: pos.x }}
          className="fixed z-[9999] pointer-events-none whitespace-nowrap rounded-lg bg-gray-800 border border-gray-700 px-2.5 py-1.5 text-xs text-gray-200 shadow-2xl"
        >
          {text}
        </span>,
        document.body
      )}
    </span>
  );
}

// ── helpers ───────────────────────────────────────────────────────────────────

function getFileIcon(mimeType: string) {
  if (mimeType.startsWith('image/')) return Image;
  if (mimeType.startsWith('video/')) return Video;
  if (mimeType.startsWith('audio/')) return Music;
  if (mimeType.startsWith('text/') || mimeType.includes('pdf')) return FileText;
  if (mimeType.includes('zip') || mimeType.includes('tar') || mimeType.includes('gzip')) return Archive;
  return File;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes === 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function formatShortType(mimeType: string): string {
  if (!mimeType) return '—';
  const sub = mimeType.split('/')[1] || mimeType;
  const map: Record<string, string> = {
    'vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX',
    'vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'XLSX',
    'vnd.openxmlformats-officedocument.presentationml.presentation': 'PPTX',
    'vnd.ms-excel': 'XLS',
    'msword': 'DOC',
    'x-zip-compressed': 'ZIP',
    'x-tar': 'TAR',
    'x-gzip': 'GZ',
    'jpeg': 'JPEG',
    'plain': 'TXT',
  };
  return (map[sub] || sub).toUpperCase();
}

// ── status badge ──────────────────────────────────────────────────────────────

interface BadgeProps { status: string }

function StatusBadge({ status }: BadgeProps) {
  const cfg: Record<string, { icon: React.ElementType; cls: string; label: string }> = {
    COMPLETED:  { icon: CheckCircle2, cls: 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20', label: 'Completed' },
    UPLOADING:  { icon: Loader2,      cls: 'text-blue-400 bg-blue-400/10 border-blue-400/20',         label: 'Uploading' },
    PAUSED:     { icon: PauseCircle,  cls: 'text-yellow-400 bg-yellow-400/10 border-yellow-400/20',   label: 'Paused' },
    PROCESSING: { icon: Clock,        cls: 'text-purple-400 bg-purple-400/10 border-purple-400/20',   label: 'Processing' },
    FAILED:     { icon: XCircle,      cls: 'text-red-400 bg-red-400/10 border-red-400/20',            label: 'Failed' },
    PENDING:    { icon: Clock,        cls: 'text-gray-400 bg-gray-400/10 border-gray-400/20',         label: 'Pending' },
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

// ── row actions ───────────────────────────────────────────────────────────────

interface ActionsProps {
  file: FileRecord;
  onDelete: (id: string) => Promise<void>;
  canDownload: boolean;
  canDelete: boolean;
}

function RowActions({ file, onDelete, canDownload, canDelete }: ActionsProps) {
  const [downloading, setDownloading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const download = async () => {
    setDownloading(true);
    try {
      const url = await filesApi.getDownloadUrl(file.id);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      a.click();
    } finally {
      setDownloading(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setShowConfirm(false);
    try {
      await onDelete(file.id);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <div className="flex items-center gap-1">
        {file.status === 'COMPLETED' && canDownload && (
          <button
            onClick={download}
            disabled={downloading}
            title="Download"
            className="p-1.5 rounded-lg text-gray-400 hover:text-blue-400 hover:bg-blue-400/10 transition-colors disabled:opacity-40"
          >
            {downloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
          </button>
        )}
        {canDelete && (
          <button
            onClick={() => setShowConfirm(true)}
            disabled={deleting}
            title="Delete"
            className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-400/10 transition-colors disabled:opacity-40"
          >
            {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
          </button>
        )}
      </div>

      <ConfirmDialog
        open={showConfirm}
        title="Delete file"
        message={`"${file.name}" will be permanently deleted from S3 and cannot be recovered.`}
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setShowConfirm(false)}
      />
    </>
  );
}

// ── inline progress bar ───────────────────────────────────────────────────────

interface InlineProgressProps { upload: ActiveUpload }

function InlineProgress({ upload }: InlineProgressProps) {
  const pct = upload.fileSize > 0
    ? Math.min(100, Math.round((upload.uploadedBytes / upload.fileSize) * 100))
    : 0;
  const isPaused = upload.status === 'PAUSED';
  return (
    <div className="mt-1">
      <div className="flex items-center justify-between mb-0.5">
        <span className="text-[10px] text-gray-500">{pct}%</span>
        {upload.speed ? (
          <span className="text-[10px] text-gray-600">
            {upload.speed > 1024 * 1024
              ? `${(upload.speed / (1024 * 1024)).toFixed(1)} MB/s`
              : `${(upload.speed / 1024).toFixed(0)} KB/s`}
          </span>
        ) : null}
      </div>
      <div className="h-1 bg-gray-800 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${isPaused ? 'bg-yellow-500' : 'bg-blue-500'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

// ── main component ────────────────────────────────────────────────────────────

interface FileTableProps {
  files: FileRecord[];
  onDelete: (id: string) => Promise<void>;
  activeUploads?: Record<string, ActiveUpload>;
}

const PAGE_SIZE = 10;

export default function FileTable({ files, onDelete, activeUploads = {} }: FileTableProps) {
  const { user } = useAuth();
  const { can } = usePermissions();
  const uploaderName = user?.name || user?.email || 'You';

  const canDownload = can('dropbox:files:download');
  const canDelete   = can('dropbox:files:delete');

  const [page, setPage] = useState(1);
  // Reset to page 1 when file list changes
  useEffect(() => { setPage(1); }, [files.length]);

  const pageFiles = useMemo(
    () => files.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [files, page]
  );

  if (files.length === 0) return null;

  return (
    <>
      {/* Desktop (md+): full table */}
      <div className="hidden md:block w-full overflow-x-auto rounded-xl border border-gray-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-800 bg-gray-900/60">
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider w-[160px]">File Name</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider w-[140px]">Progress</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Type</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Size</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Start Time</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">End Time</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Uploaded By</th>
              {(canDownload || canDelete) && (
                <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800/60">
            {pageFiles.map(file => {
              const Icon = getFileIcon(file.mimeType);
              const isCompleted = file.status === 'COMPLETED';
              const liveUpload = activeUploads[file.id];
              const showProgress = liveUpload && ['UPLOADING', 'PAUSED'].includes(liveUpload.status);
              return (
                <tr key={file.id} className="hover:bg-gray-800/30 transition-colors group">
                  {/* File Name */}
                  <td className="px-4 py-3 max-w-[160px]">
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon size={15} className="flex-shrink-0 text-blue-400" />
                      <TruncateTooltip text={file.name} className="text-gray-200 font-medium text-xs flex-1 min-w-0" />
                    </div>
                  </td>
                  {/* Progress */}
                  <td className="px-4 py-3 w-[140px]">
                    {showProgress ? (
                      <InlineProgress upload={liveUpload} />
                    ) : isCompleted ? (
                      <div className="flex items-center gap-1.5">
                        <div className="flex-1 h-1 bg-emerald-500/20 rounded-full overflow-hidden">
                          <div className="h-full bg-emerald-500 rounded-full w-full" />
                        </div>
                        <span className="text-[10px] text-emerald-400 flex-shrink-0">100%</span>
                      </div>
                    ) : (
                      <span className="text-gray-600 text-xs">—</span>
                    )}
                  </td>
                  {/* Type */}
                  <td className="px-4 py-3">
                    <span className="text-gray-400">{formatShortType(file.mimeType)}</span>
                  </td>
                  {/* Size */}
                  <td className="px-4 py-3 text-gray-400 whitespace-nowrap">
                    {formatBytes(Number(file.size))}
                  </td>
                  {/* Start Time */}
                  <td className="px-4 py-3 text-gray-400 whitespace-nowrap text-xs">
                    {formatDateTime(file.createdAt)}
                  </td>
                  {/* End Time */}
                  <td className="px-4 py-3 text-gray-400 whitespace-nowrap text-xs">
                    {isCompleted ? formatDateTime(file.updatedAt) : <span className="text-gray-600">—</span>}
                  </td>
                  {/* Status */}
                  <td className="px-4 py-3">
                    <StatusBadge status={file.status} />
                  </td>
                  {/* Uploaded By */}
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      {user?.picture && (
                        <img src={user.picture} alt="" className="w-5 h-5 rounded-full flex-shrink-0" />
                      )}
                      <span className="text-gray-400 text-xs truncate max-w-[100px]">{uploaderName}</span>
                    </div>
                  </td>
                  {/* Actions */}
                  {(canDownload || canDelete) && (
                    <td className="px-4 py-3">
                      <div className="flex justify-end">
                        <RowActions
                          file={file}
                          onDelete={onDelete}
                          canDownload={canDownload}
                          canDelete={canDelete}
                        />
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        <Pagination total={files.length} page={page} pageSize={PAGE_SIZE} onChange={setPage} />
      </div>

      {/* Mobile (< md): card list */}
      <div className="md:hidden space-y-3">
        {pageFiles.map(file => {
          const Icon = getFileIcon(file.mimeType);
          const isCompleted = file.status === 'COMPLETED';
          const liveUpload = activeUploads[file.id];
          const showProgress = liveUpload && ['UPLOADING', 'PAUSED'].includes(liveUpload.status);
          return (
            <div
              key={file.id}
              className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-3"
            >
              {/* Top row: icon + name + actions */}
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-blue-500/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Icon size={16} className="text-blue-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <TruncateTooltip text={file.name} className="text-sm font-medium text-gray-200 w-full" />
                  <p className="text-xs text-gray-500 mt-0.5">
                    {formatShortType(file.mimeType)} · {formatBytes(Number(file.size))}
                  </p>
                  {showProgress && <div className="mt-1.5"><InlineProgress upload={liveUpload} /></div>}
                </div>
                {(canDownload || canDelete) && (
                  <RowActions
                    file={file}
                    onDelete={onDelete}
                    canDownload={canDownload}
                    canDelete={canDelete}
                  />
                )}
              </div>

              {/* Status */}
              <div className="flex items-center justify-between">
                <StatusBadge status={file.status} />
                {/* Uploader */}
                <div className="flex items-center gap-1.5">
                  {user?.picture && (
                    <img src={user.picture} alt="" className="w-4 h-4 rounded-full" />
                  )}
                  <span className="text-xs text-gray-500">{uploaderName}</span>
                </div>
              </div>

              {/* Time row */}
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-800">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-gray-600 mb-0.5">Start Time</p>
                  <p className="text-xs text-gray-400">{formatTime(file.createdAt)}</p>
                  <p className="text-[10px] text-gray-600">{new Date(file.createdAt).toLocaleDateString()}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-gray-600 mb-0.5">End Time</p>
                  {isCompleted ? (
                    <>
                      <p className="text-xs text-gray-400">{formatTime(file.updatedAt)}</p>
                      <p className="text-[10px] text-gray-600">{new Date(file.updatedAt).toLocaleDateString()}</p>
                    </>
                  ) : (
                    <p className="text-xs text-gray-600">—</p>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        {files.length > PAGE_SIZE && (
          <div className="rounded-xl border border-gray-800 bg-gray-900/40">
            <Pagination total={files.length} page={page} pageSize={PAGE_SIZE} onChange={setPage} />
          </div>
        )}
      </div>
    </>
  );
}
