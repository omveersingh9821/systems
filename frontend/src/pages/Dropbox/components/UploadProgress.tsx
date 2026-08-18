import { Pause, Play, X, AlertCircle, CheckCircle } from 'lucide-react';
import type { ActiveUpload } from '../../../types/dropbox';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatSpeed(bytesPerSec: number): string {
  return `${formatBytes(bytesPerSec)}/s`;
}

function formatTime(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) return '--';
  if (seconds < 60) return `${Math.ceil(seconds)}s`;
  const min = Math.floor(seconds / 60);
  const sec = Math.ceil(seconds % 60);
  return `${min}m ${sec}s`;
}

interface UploadProgressProps {
  upload: ActiveUpload;
  fileRef?: File;
  onPause: () => void;
  onResume: (file: File) => void;
  onCancel: () => void;
}

export default function UploadProgress({
  upload,
  fileRef,
  onPause,
  onResume,
  onCancel,
}: UploadProgressProps) {
  const percent = upload.fileSize > 0
    ? Math.min(100, Math.round((upload.uploadedBytes / upload.fileSize) * 100))
    : 0;

  const remaining = upload.speed && upload.speed > 0
    ? (upload.fileSize - upload.uploadedBytes) / upload.speed
    : null;

  const isCompleted = upload.status === 'COMPLETED';
  const isFailed = upload.status === 'FAILED';
  const isPaused = upload.status === 'PAUSED';
  const isUploading = upload.status === 'UPLOADING';

  return (
    <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
      <div className="flex items-start justify-between mb-2">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-200 truncate">{upload.fileName}</p>
          <p className="text-xs text-gray-500 mt-0.5">
            {isCompleted ? (
              <span className="text-green-400">Upload complete</span>
            ) : isFailed ? (
              <span className="text-red-400">Upload failed</span>
            ) : isPaused ? (
              <span className="text-yellow-400">Paused</span>
            ) : (
              <>
                {formatBytes(upload.uploadedBytes)} / {formatBytes(upload.fileSize)}
                {upload.speed ? ` • ${formatSpeed(upload.speed)}` : ''}
                {remaining ? ` • ${formatTime(remaining)} remaining` : ''}
              </>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2 ml-3 flex-shrink-0">
          {isCompleted && <CheckCircle size={16} className="text-green-400" />}
          {isFailed && <AlertCircle size={16} className="text-red-400" />}
          {isUploading && upload.type === 'multipart' && (
            <button
              onClick={onPause}
              className="p-1 rounded hover:bg-gray-700 text-gray-400 hover:text-gray-200 transition-colors"
              title="Pause"
            >
              <Pause size={14} />
            </button>
          )}
          {isPaused && fileRef && (
            <button
              onClick={() => onResume(fileRef)}
              className="p-1 rounded hover:bg-gray-700 text-gray-400 hover:text-gray-200 transition-colors"
              title="Resume"
            >
              <Play size={14} />
            </button>
          )}
          {!isCompleted && (
            <button
              onClick={onCancel}
              className="p-1 rounded hover:bg-gray-700 text-gray-400 hover:text-red-400 transition-colors"
              title="Cancel"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {!isCompleted && !isFailed && (
        <div className="mt-2">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-gray-500">{percent}%</span>
            {upload.type === 'multipart' && upload.totalChunks && (
              <span className="text-xs text-gray-600">
                Part {upload.currentChunk || 0}/{upload.totalChunks}
              </span>
            )}
          </div>
          <div className="h-1.5 bg-gray-700 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isPaused ? 'bg-yellow-500' : 'bg-blue-500'
              }`}
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
