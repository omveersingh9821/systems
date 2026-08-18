import { ReactNode } from 'react';
import { usePermissions } from '../contexts/PermissionContext';

interface CanProps {
  /** Single permission — user must have this */
  permission?: string;
  /** User must have ALL of these */
  permissions?: string[];
  /** User must have ANY of these */
  anyOf?: string[];
  /** Shown when check fails (default: null) */
  fallback?: ReactNode;
  children: ReactNode;
}

export default function Can({ permission, permissions, anyOf, fallback = null, children }: CanProps) {
  const { can, hasAll, hasAny } = usePermissions();

  let allowed = true;

  if (permission !== undefined) {
    allowed = allowed && can(permission);
  }

  if (permissions !== undefined && permissions.length > 0) {
    allowed = allowed && hasAll(...permissions);
  }

  if (anyOf !== undefined && anyOf.length > 0) {
    allowed = allowed && hasAny(...anyOf);
  }

  return <>{allowed ? children : fallback}</>;
}
