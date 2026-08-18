import { Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { usePermissions } from '../contexts/PermissionContext';
import type { AppRoute } from '../config/types';

interface Props {
  route: AppRoute;
  children: React.ReactNode;
}

/**
 * Route-level permission guard — defense-in-depth layer.
 *
 * The sidebar already hides unauthorized links, but a user can still type
 * a URL directly. This guard blocks rendering before the component mounts.
 *
 * Permission values come entirely from the Auth Service via PermissionContext.
 * This component only reads the permission KEY from the route config and
 * delegates the true/false decision to can() / isRootUser from Auth Service.
 *
 *   Auth Service → PermissionContext → can(route.permission) → allow / redirect
 */
export default function PermissionGuard({ route, children }: Props) {
  const { isRootUser, can, loading } = usePermissions();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 size={20} className="animate-spin text-gray-600" />
      </div>
    );
  }

  // Root-only gate — isRootUser comes from Auth Service, never hardcoded
  if (route.requiresRoot && !isRootUser) {
    return <Navigate to="/" replace />;
  }

  // Permission key gate — can() checks Auth Service-provided permissions array
  if (route.permission && !can(route.permission)) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
