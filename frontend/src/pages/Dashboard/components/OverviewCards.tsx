import { Users, Shield, Lock, Layers, Crown } from 'lucide-react';
import type { DashboardData } from '../index';

interface StatCardProps {
  icon: React.ElementType;
  label: string;
  value: number;
  sub?: string;
  color: string;
}

function StatCard({ icon: Icon, label, value, sub, color }: StatCardProps) {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 flex items-start gap-3">
      <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${color}`}>
        <Icon size={16} />
      </div>
      <div className="min-w-0">
        <p className="text-xs text-gray-500">{label}</p>
        <p className="text-2xl font-semibold text-gray-100 leading-tight mt-0.5">{value}</p>
        {sub && <p className="text-xs text-gray-600 mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

export default function OverviewCards({ data }: { data: DashboardData }) {
  const rootUsers = data.users.filter(u => u.isRootUser).length;
  const totalPermissions = new Set(data.policies.flatMap(p => p.permissions)).size;

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      <StatCard
        icon={Users}
        label="Total Users"
        value={data.users.length}
        sub={`${rootUsers} root`}
        color="bg-blue-500/10 text-blue-400"
      />
      <StatCard
        icon={Crown}
        label="Root Users"
        value={rootUsers}
        color="bg-amber-500/10 text-amber-400"
      />
      <StatCard
        icon={Shield}
        label="Roles"
        value={data.roles.length}
        sub={`${data.roles.filter(r => r.isSystem).length} system`}
        color="bg-purple-500/10 text-purple-400"
      />
      <StatCard
        icon={Lock}
        label="Policies"
        value={data.policies.length}
        sub={`${totalPermissions} unique perms`}
        color="bg-emerald-500/10 text-emerald-400"
      />
      <StatCard
        icon={Layers}
        label="Groups"
        value={data.groups.length}
        color="bg-indigo-500/10 text-indigo-400"
      />
    </div>
  );
}
