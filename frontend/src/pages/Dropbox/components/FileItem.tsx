import { useState } from 'react';
import {
  File, Folder, Download, Trash2, Edit3, MoreHorizontal, Image, Video, Music, FileText, Archive
} from 'lucide-react';
import type { FileRecord, FolderRecord } from '../../../types/dropbox';
import { files as filesApi } from '../../../services/dropboxApi';

function getFileIcon(mimeType: string) {
  if (mimeType.startsWith('image/')) return Image;
  if (mimeType.startsWith('video/')) return Video;
  if (mimeType.startsWith('audio/')) return Music;
  if (mimeType.startsWith('text/') || mimeType.includes('pdf')) return FileText;
  if (mimeType.includes('zip') || mimeType.includes('tar') || mimeType.includes('gzip')) return Archive;
  return File;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function statusBadge(status: string) {
  const map: Record<string, string> = {
    UPLOADING: 'text-blue-400',
    PAUSED: 'text-yellow-400',
    PROCESSING: 'text-purple-400',
    FAILED: 'text-red-400',
    PENDING: 'text-gray-400',
  };
  if (status === 'COMPLETED') return null;
  return <span className={`text-xs ${map[status] || 'text-gray-400'}`}>{status}</span>;
}

interface FolderItemProps {
  folder: FolderRecord;
  onNavigate: (folder: FolderRecord) => void;
  onRename: (id: string, name: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function FolderItem({ folder, onNavigate, onRename, onDelete }: FolderItemProps) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(folder.name);
  const [menuOpen, setMenuOpen] = useState(false);

  const save = async () => {
    if (name.trim() && name !== folder.name) {
      await onRename(folder.id, name.trim());
    }
    setEditing(false);
  };

  return (
    <div
      className="group flex items-center gap-3 px-4 py-2.5 hover:bg-gray-800/50 rounded-lg cursor-pointer transition-colors"
      onDoubleClick={() => !editing && onNavigate(folder)}
    >
      <Folder size={18} className="text-blue-400 flex-shrink-0" />
      <div className="flex-1 min-w-0">
        {editing ? (
          <input
            autoFocus
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false); }}
            onBlur={save}
            className="bg-gray-700 text-gray-200 text-sm px-2 py-0.5 rounded w-full outline-none border border-blue-500"
            onClick={e => e.stopPropagation()}
          />
        ) : (
          <span className="text-sm text-gray-200 truncate block">{folder.name}</span>
        )}
      </div>
      <div className="relative flex-shrink-0">
        <button
          onClick={e => { e.stopPropagation(); setMenuOpen(o => !o); }}
          className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-gray-700 text-gray-400 transition-all"
        >
          <MoreHorizontal size={14} />
        </button>
        {menuOpen && (
          <div
            className="absolute right-0 top-6 bg-gray-800 border border-gray-700 rounded-lg shadow-xl z-10 py-1 min-w-[140px]"
            onMouseLeave={() => setMenuOpen(false)}
          >
            <button
              className="flex items-center gap-2 px-3 py-1.5 text-sm text-gray-300 hover:bg-gray-700 w-full"
              onClick={e => { e.stopPropagation(); setMenuOpen(false); onNavigate(folder); }}
            >
              <Folder size={14} /> Open
            </button>
            <button
              className="flex items-center gap-2 px-3 py-1.5 text-sm text-gray-300 hover:bg-gray-700 w-full"
              onClick={e => { e.stopPropagation(); setMenuOpen(false); setEditing(true); }}
            >
              <Edit3 size={14} /> Rename
            </button>
            <button
              className="flex items-center gap-2 px-3 py-1.5 text-sm text-red-400 hover:bg-gray-700 w-full"
              onClick={e => { e.stopPropagation(); setMenuOpen(false); onDelete(folder.id); }}
            >
              <Trash2 size={14} /> Delete
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

interface FileItemProps {
  file: FileRecord;
  onRename: (id: string, name: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function FileItem({ file, onRename, onDelete }: FileItemProps) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(file.name);
  const [menuOpen, setMenuOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const Icon = getFileIcon(file.mimeType);

  const save = async () => {
    if (name.trim() && name !== file.name) {
      await onRename(file.id, name.trim());
    }
    setEditing(false);
  };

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

  const isReady = file.status === 'COMPLETED';

  return (
    <div className="group flex items-center gap-3 px-4 py-2.5 hover:bg-gray-800/50 rounded-lg transition-colors">
      <Icon size={18} className={`flex-shrink-0 ${isReady ? 'text-gray-400' : 'text-gray-600'}`} />
      <div className="flex-1 min-w-0">
        {editing ? (
          <input
            autoFocus
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false); }}
            onBlur={save}
            className="bg-gray-700 text-gray-200 text-sm px-2 py-0.5 rounded w-full outline-none border border-blue-500"
          />
        ) : (
          <div className="flex items-center gap-2">
            <span className={`text-sm truncate ${isReady ? 'text-gray-200' : 'text-gray-400'}`}>{file.name}</span>
            {statusBadge(file.status)}
          </div>
        )}
        <span className="text-xs text-gray-600">{formatBytes(Number(file.size))}</span>
      </div>
      <div className="relative flex-shrink-0">
        <button
          onClick={e => { e.stopPropagation(); setMenuOpen(o => !o); }}
          className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-gray-700 text-gray-400 transition-all"
        >
          <MoreHorizontal size={14} />
        </button>
        {menuOpen && (
          <div
            className="absolute right-0 top-6 bg-gray-800 border border-gray-700 rounded-lg shadow-xl z-10 py-1 min-w-[140px]"
            onMouseLeave={() => setMenuOpen(false)}
          >
            {isReady && (
              <button
                className="flex items-center gap-2 px-3 py-1.5 text-sm text-gray-300 hover:bg-gray-700 w-full"
                onClick={e => { e.stopPropagation(); setMenuOpen(false); download(); }}
                disabled={downloading}
              >
                <Download size={14} /> {downloading ? 'Getting URL...' : 'Download'}
              </button>
            )}
            <button
              className="flex items-center gap-2 px-3 py-1.5 text-sm text-gray-300 hover:bg-gray-700 w-full"
              onClick={e => { e.stopPropagation(); setMenuOpen(false); setEditing(true); }}
            >
              <Edit3 size={14} /> Rename
            </button>
            <button
              className="flex items-center gap-2 px-3 py-1.5 text-sm text-red-400 hover:bg-gray-700 w-full"
              onClick={e => { e.stopPropagation(); setMenuOpen(false); onDelete(file.id); }}
            >
              <Trash2 size={14} /> Delete
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
