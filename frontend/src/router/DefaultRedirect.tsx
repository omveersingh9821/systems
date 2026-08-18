import { Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { usePermissions } from '../contexts/PermissionContext';
import { LAST_PATH_KEY } from './constants';

/** Sends the user to their last page, or a role-appropriate default */
export default function DefaultRedirect() {
  const { isRootUser, loading } = usePermissions();
  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 size={20} className="animate-spin text-gray-600" />
      </div>
    );
  }
  const lastPath = localStorage.getItem(LAST_PATH_KEY);
  return <Navigate to={lastPath || (isRootUser ? '/dashboard' : '/dropbox')} replace />;
}
