import { useRef, useEffect, useCallback } from 'react';
import { useLocation, useNavigate, Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useFiles } from './hooks/useFiles';
import { useUpload } from './hooks/useUpload';
import FileBrowser from './components/FileBrowser';
import UploadsView from './components/UploadsView';
import Analytics from './components/Analytics';
import Docs from './components/Docs';

export default function DropboxPage() {
  const location = useLocation();
  const navigate = useNavigate();

  // Derive tab from pathname: /dropbox/uploads → 'uploads'
  const segments = location.pathname.split('/').filter(Boolean);
  const sub = segments[1]; // 'files' | 'uploads' | 'analytics' | 'docs' | undefined
  const tab = sub === 'uploads' ? 'uploads' : sub === 'analytics' ? 'analytics' : sub === 'docs' ? 'docs' : 'files';

  const filesHook = useFiles();
  const fileRefs = useRef<Map<string, File>>(new Map());
  const refreshRef = useRef(filesHook.refresh);
  refreshRef.current = filesHook.refresh;

  const handleFileComplete = useCallback(() => {
    setTimeout(() => refreshRef.current(), 800);
  }, []);

  const { activeUploads, startUpload, pauseUpload, resumeUpload, cancelUpload } =
    useUpload(handleFileComplete);

  useEffect(() => {
    if (tab === 'files') filesHook.refresh();
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleUpload = async (files: File[]) => {
    for (const file of files) {
      const fileId = await startUpload(file);
      if (fileId) fileRefs.current.set(fileId, file);
    }
  };

  const activeUploadList = Object.values(activeUploads);

  // Redirect bare /dropbox → /dropbox/files
  if (!sub) return <Navigate to="/dropbox/files" replace />;

  return (
    <div className="flex flex-col h-full bg-gray-950 overflow-hidden">
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {tab === 'docs' ? (
          <div className="flex-1 overflow-y-auto p-6">
            <Docs />
          </div>
        ) : tab === 'analytics' ? (
          <div className="flex-1 overflow-y-auto">
            <Analytics />
          </div>
        ) : tab === 'uploads' ? (
          <div className="flex-1 overflow-y-auto">
            <UploadsView
              activeUploads={activeUploads}
              fileRefs={fileRefs.current}
              onPause={pauseUpload}
              onResume={resumeUpload}
              onCancel={cancelUpload}
            />
          </div>
        ) : (
          <FileBrowser hook={filesHook} onUpload={handleUpload} activeUploads={activeUploads} />
        )}
      </div>

      {/* Mini indicator — jump to Uploads tab */}
      {tab !== 'uploads' && activeUploadList.length > 0 && (
        <button
          onClick={() => navigate('/dropbox/uploads')}
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium px-3 py-2 rounded-full shadow-lg transition-colors"
        >
          <Loader2 size={13} className="animate-spin" />
          {activeUploadList.length} uploading — View
        </button>
      )}
    </div>
  );
}
