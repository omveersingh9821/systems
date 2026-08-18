import { useRef } from 'react';
import { Upload, Loader } from 'lucide-react';
import FileTable from './FileTable';
import type { useFiles } from '../hooks/useFiles';
import type { ActiveUpload } from '../../../types/dropbox';
import Can from '../../../components/Can';
import { usePermissions } from '../../../contexts/PermissionContext';

type FilesHook = ReturnType<typeof useFiles>;

interface FileBrowserProps {
  hook: FilesHook;
  onUpload: (files: File[]) => void;
  activeUploads?: Record<string, ActiveUpload>;
}

export default function FileBrowser({ hook, onUpload, activeUploads = {} }: FileBrowserProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { can } = usePermissions();

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (!can('dropbox:files:upload')) return;
    const dropped = Array.from(e.dataTransfer.files);
    if (dropped.length > 0) onUpload(dropped);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length > 0) onUpload(selected);
    e.target.value = '';
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-4 md:px-6 py-3 md:py-4 border-b border-gray-800">
        <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">My Files</h2>
        <div className="flex items-center gap-2">
          <Can permission="dropbox:files:upload">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3 md:px-4 py-1.5 text-sm bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors"
            >
              <Upload size={15} />
              <span className="hidden sm:inline">Upload Files</span>
              <span className="sm:hidden">Upload</span>
            </button>
            <input ref={fileInputRef} type="file" multiple className="hidden" onChange={handleFileSelect} />
          </Can>
        </div>
      </div>

      {/* Content */}
      <div
        className="flex-1 overflow-y-auto p-3 md:p-4"
        onDragOver={e => e.preventDefault()}
        onDrop={handleDrop}
      >
        {hook.loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader size={24} className="text-gray-600 animate-spin" />
          </div>
        ) : hook.error ? (
          <div className="text-red-400 text-sm text-center py-20">{hook.error}</div>
        ) : hook.fileList.length === 0 ? (
          <div className="text-center py-20">
            <Upload size={32} className="text-gray-700 mx-auto mb-3" />
            <p className="text-gray-500 text-sm">
              {can('dropbox:files:upload') ? 'Drop files here or click Upload' : 'No files uploaded yet'}
            </p>
          </div>
        ) : (
          <FileTable
            files={hook.fileList}
            onDelete={hook.deleteFile}
            activeUploads={activeUploads}
          />
        )}
      </div>
    </div>
  );
}
