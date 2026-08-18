import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { Role, Policy } from '../../../services/authApi';

export default function RolesPanel({ roles, policies }: { roles: Role[]; policies: Policy[] }) {
  const navigate = useNavigate();

  const policyMap = Object.fromEntries(policies.map(p => [p.id, p]));

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800">
        <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Roles</h3>
        <span className="text-xs text-gray-600">{roles.length} total</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-800/60 bg-gray-900/40">
              <th className="text-left px-4 py-2.5 text-[10px] font-semibold text-gray-600 uppercase tracking-wider">Role</th>
              <th className="text-left px-4 py-2.5 text-[10px] font-semibold text-gray-600 uppercase tracking-wider">Policies</th>
              <th className="text-left px-4 py-2.5 text-[10px] font-semibold text-gray-600 uppercase tracking-wider">Permissions</th>
              <th className="text-left px-4 py-2.5 text-[10px] font-semibold text-gray-600 uppercase tracking-wider">Type</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800/40">
            {roles.map(role => {
              // Count unique permissions across all attached policies
              const permCount = new Set(
                role.policyIds.flatMap(pid => policyMap[pid]?.permissions ?? [])
              ).size;

              return (
                <tr key={role.id} className="hover:bg-gray-800/30 transition-colors">
                  <td className="px-4 py-2.5">
                    <p className="text-xs font-medium text-gray-200">{role.name}</p>
                    {role.description && (
                      <p className="text-[11px] text-gray-600 truncate max-w-[200px]">{role.description}</p>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {(role.policies ?? []).slice(0, 2).map((p: any) => (
                        <span key={p.id ?? p._id} className="px-1.5 py-0.5 rounded text-[10px] bg-purple-500/10 text-purple-400 border border-purple-500/20">
                          {p.name}
                        </span>
                      ))}
                      {(role.policies ?? []).length > 2 && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-gray-700/60 text-gray-500 border border-gray-700">
                          +{(role.policies ?? []).length - 2}
                        </span>
                      )}
                      {(role.policies ?? []).length === 0 && (
                        <span className="text-[11px] text-gray-600">None</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-gray-400">{permCount}</td>
                  <td className="px-4 py-2.5">
                    {role.isSystem ? (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-purple-500/10 text-purple-400 border border-purple-500/20">
                        System
                      </span>
                    ) : (
                      <span className="text-[11px] text-gray-600">Custom</span>
                    )}
                  </td>
                </tr>
              );
            })}
            {roles.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-xs text-gray-600 text-center">No roles found</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="border-t border-gray-800 px-4 py-2.5">
        <button
          onClick={() => navigate('/rbac')}
          className="flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 transition-colors"
        >
          Manage Roles in Access Control
          <ArrowRight size={12} />
        </button>
      </div>
    </div>
  );
}
