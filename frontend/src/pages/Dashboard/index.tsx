import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { usePermissions } from '../../contexts/PermissionContext';
import { useAuth } from '../../context/AuthContext';
import { usersApi, rolesApi, policiesApi, groupsApi, RBACUser, Role, Policy, Group } from '../../services/authApi';
import OverviewCards from './components/OverviewCards';
import UsersPanel from './components/UsersPanel';
import ServiceHealth from './components/ServiceHealth';
import RolesPanel from './components/RolesPanel';
import SystemsPanel from './components/SystemsPanel';
import QuickActions from './components/QuickActions';

export interface DashboardData {
  users: RBACUser[];
  roles: Role[];
  policies: Policy[];
  groups: Group[];
}

export default function DashboardPage() {
  const { isRootUser, loading: permLoading } = usePermissions();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [users, roles, policies, groups] = await Promise.all([
        usersApi.list(),
        rolesApi.list(),
        policiesApi.list(),
        groupsApi.list(),
      ]);
      setData({ users, roles, policies, groups });
    } catch (e: any) {
      setError(e?.response?.data?.error || e?.message || 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  // Redirect non-root users away
  useEffect(() => {
    if (!permLoading && !isRootUser) {
      const lastPath = localStorage.getItem('app_last_path');
      navigate(lastPath && lastPath !== '/dashboard' ? lastPath : '/dropbox', { replace: true });
    }
  }, [isRootUser, permLoading, navigate]);

  useEffect(() => {
    if (isRootUser) load();
  }, [isRootUser, load]);

  if (permLoading) {
    return (
      <div className="flex items-center justify-center h-full py-20">
        <Loader2 size={24} className="animate-spin text-gray-600" />
      </div>
    );
  }

  if (!isRootUser) return null;

  return (
    <div className="flex flex-col min-h-full bg-gray-950">
      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <div className="sticky top-0 z-10 px-6 py-5 border-b border-gray-800 bg-gray-950/95 backdrop-blur-sm flex items-center justify-between flex-shrink-0">
        <div>
          <h1 className="text-base font-semibold text-gray-100">
            Welcome back, {user?.name?.split(' ')[0] ?? 'Root User'}
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">Platform control center</p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-medium">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
          Root User
        </span>
      </div>

      <div className="flex-1 p-6 space-y-6">
        {loading && (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={24} className="animate-spin text-gray-600" />
          </div>
        )}

        {error && !loading && (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
            <p className="text-sm text-red-400">{error}</p>
            <button
              onClick={load}
              className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs rounded-lg transition-colors"
            >
              Retry
            </button>
          </div>
        )}

        {data && !loading && (
          <>
            {/* Overview stat cards */}
            <OverviewCards data={data} />

            {/* Two-column: Users + Health */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <UsersPanel users={data.users} />
              <ServiceHealth />
            </div>

            {/* Roles + Quick Actions */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2">
                <RolesPanel roles={data.roles} policies={data.policies} />
              </div>
              <QuickActions />
            </div>

            {/* Systems full width */}
            <SystemsPanel />
          </>
        )}
      </div>
    </div>
  );
}
