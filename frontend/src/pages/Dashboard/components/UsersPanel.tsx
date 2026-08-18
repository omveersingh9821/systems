import { useNavigate } from 'react-router-dom';
import { Crown, ArrowRight } from 'lucide-react';
import type { RBACUser } from '../../../services/authApi';

export default function UsersPanel({ users }: { users: RBACUser[] }) {
  const navigate = useNavigate();

  // Show most recently registered users first (last 6)
  const recent = [...users].slice(0, 6);

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800">
        <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Users</h3>
        <span className="text-xs text-gray-600">{users.length} total</span>
      </div>

      <div className="divide-y divide-gray-800/60">
        {recent.map(u => (
          <div key={u.id} className="flex items-center gap-3 px-4 py-2.5 hover:bg-gray-800/30 transition-colors">
            {u.picture ? (
              <img
                src={u.picture}
                alt={u.name}
                className="w-7 h-7 rounded-full flex-shrink-0"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-7 h-7 rounded-full bg-blue-600/30 flex items-center justify-center flex-shrink-0">
                <span className="text-xs text-blue-400 font-medium">{u.name[0]}</span>
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-gray-200 truncate">{u.name}</p>
              <p className="text-[11px] text-gray-500 truncate">{u.email}</p>
            </div>
            <div className="flex items-center gap-1.5 flex-shrink-0">
              {u.isRootUser && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  <Crown size={8} />
                  Root
                </span>
              )}
              {(u.roles ?? []).slice(0, 1).map((r: any) => (
                <span key={r.id ?? r._id} className="px-1.5 py-0.5 rounded text-[10px] bg-blue-500/10 text-blue-400 border border-blue-500/20">
                  {r.name}
                </span>
              ))}
            </div>
          </div>
        ))}

        {users.length === 0 && (
          <p className="px-4 py-6 text-xs text-gray-600 text-center">No users registered yet</p>
        )}
      </div>

      <div className="border-t border-gray-800 px-4 py-2.5">
        <button
          onClick={() => navigate('/rbac')}
          className="flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 transition-colors"
        >
          Manage in Access Control
          <ArrowRight size={12} />
        </button>
      </div>
    </div>
  );
}
