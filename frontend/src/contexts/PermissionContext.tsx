import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from 'react';
import { permissionsApi } from '../services/authApi';
import { useAuth } from '../context/AuthContext';

// ── Types ──────────────────────────────────────────────────────────────────────

interface PermissionContextValue {
  permissions: string[];
  isRootUser: boolean;
  can: (permission: string) => boolean;
  hasAny: (...perms: string[]) => boolean;
  hasAll: (...perms: string[]) => boolean;
  loading: boolean;
  refresh: () => Promise<void>;
}

// ── Context ────────────────────────────────────────────────────────────────────

const PermissionContext = createContext<PermissionContextValue | null>(null);

// ── Provider ───────────────────────────────────────────────────────────────────

export function PermissionProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [permissions, setPermissions] = useState<string[]>([]);
  const [isRootUser, setIsRootUser] = useState(false);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!user) {
      setPermissions([]);
      setIsRootUser(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const result = await permissionsApi.getMyPermissions();
      setPermissions(result.permissions);
      setIsRootUser(result.isRootUser);
    } catch {
      // Auth service down — graceful degradation
      setPermissions([]);
      setIsRootUser(false);
    } finally {
      setLoading(false);
    }
  }, [user]);

  // Fetch on mount and whenever the logged-in user changes
  useEffect(() => {
    refresh();
  }, [refresh]);

  const can = useCallback(
    (permission: string) => isRootUser || permissions.includes(permission),
    [permissions, isRootUser]
  );

  const hasAny = useCallback(
    (...perms: string[]) => isRootUser || perms.some(p => permissions.includes(p)),
    [permissions, isRootUser]
  );

  const hasAll = useCallback(
    (...perms: string[]) => isRootUser || perms.every(p => permissions.includes(p)),
    [permissions, isRootUser]
  );

  return (
    <PermissionContext.Provider
      value={{ permissions, isRootUser, can, hasAny, hasAll, loading, refresh }}
    >
      {children}
    </PermissionContext.Provider>
  );
}

// ── Hook ───────────────────────────────────────────────────────────────────────

export function usePermissions(): PermissionContextValue {
  const ctx = useContext(PermissionContext);
  if (!ctx) throw new Error('usePermissions must be used inside PermissionProvider');
  return ctx;
}
