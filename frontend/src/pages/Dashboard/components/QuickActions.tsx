import { useNavigate } from 'react-router-dom';
import { Users, Shield, Lock, FolderOpen, Layers } from 'lucide-react';

interface Action {
  label: string;
  description: string;
  icon: React.ElementType;
  path: string;
  color: string;
}

const ACTIONS: Action[] = [
  {
    label: 'Manage Users',
    description: 'Assign roles, groups & root access',
    icon: Users,
    path: '/rbac',
    color: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
  },
  {
    label: 'Manage Roles',
    description: 'Create and update platform roles',
    icon: Shield,
    path: '/rbac',
    color: 'text-purple-400 bg-purple-500/10 border-purple-500/20',
  },
  {
    label: 'Manage Policies',
    description: 'Define permission sets',
    icon: Lock,
    path: '/rbac',
    color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  },
  {
    label: 'Manage Groups',
    description: 'Organise users into groups',
    icon: Layers,
    path: '/rbac',
    color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20',
  },
  {
    label: 'Dropbox',
    description: 'Open file storage system',
    icon: FolderOpen,
    path: '/dropbox',
    color: 'text-gray-400 bg-gray-500/10 border-gray-500/20',
  },
];

export default function QuickActions() {
  const navigate = useNavigate();

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-800">
        <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Quick Actions</h3>
      </div>

      <div className="p-3 space-y-2">
        {ACTIONS.map(action => {
          const Icon = action.icon;
          return (
            <button
              key={action.label}
              onClick={() => navigate(action.path)}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border border-gray-800 hover:border-gray-700 hover:bg-gray-800/40 transition-colors text-left group"
            >
              <div className={`w-7 h-7 rounded-lg border flex items-center justify-center flex-shrink-0 ${action.color}`}>
                <Icon size={13} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-gray-200 group-hover:text-white transition-colors">
                  {action.label}
                </p>
                <p className="text-[10px] text-gray-600">{action.description}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
