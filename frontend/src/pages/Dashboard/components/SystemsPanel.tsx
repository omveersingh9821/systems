import { useNavigate } from 'react-router-dom';
import { FolderOpen, Link, ShieldCheck, Bell, Camera, MessageCircle, Play, Car, CreditCard, ExternalLink } from 'lucide-react';

interface SystemDef {
  path: string;
  label: string;
  icon: React.ElementType;
  active: boolean;
  service: string;
}

const SYSTEMS: SystemDef[] = [
  { path: '/dropbox',       label: 'Dropbox',        icon: FolderOpen,    active: true,  service: 'dropbox-service (port 3002)' },
  { path: '/url-shortener', label: 'URL Shortener',  icon: Link,          active: true,  service: 'url-service'                  },
  { path: '/rate-limiter',  label: 'Rate Limiter',   icon: ShieldCheck,   active: true,  service: 'rate-service'                 },
  { path: '/notifications', label: 'Notifications',  icon: Bell,          active: false, service: '—'                           },
  { path: '/instagram',     label: 'Instagram',      icon: Camera,        active: false, service: '—'                           },
  { path: '/whatsapp',      label: 'WhatsApp',       icon: MessageCircle, active: false, service: '—'                           },
  { path: '/youtube',       label: 'YouTube',        icon: Play,          active: false, service: '—'                           },
  { path: '/uber',          label: 'Uber',           icon: Car,           active: false, service: '—'                           },
  { path: '/payments',      label: 'Payments',       icon: CreditCard,    active: false, service: '—'                           },
];

export default function SystemsPanel() {
  const navigate = useNavigate();

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800">
        <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Systems</h3>
        <div className="flex items-center gap-3 text-[10px] text-gray-600">
          <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> Active</span>
          <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-gray-600" /> Planned</span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-800/60 bg-gray-900/40">
              <th className="text-left px-4 py-2.5 text-[10px] font-semibold text-gray-600 uppercase tracking-wider">System</th>
              <th className="text-left px-4 py-2.5 text-[10px] font-semibold text-gray-600 uppercase tracking-wider">Status</th>
              <th className="text-left px-4 py-2.5 text-[10px] font-semibold text-gray-600 uppercase tracking-wider">Backend Service</th>
              <th className="text-right px-4 py-2.5 text-[10px] font-semibold text-gray-600 uppercase tracking-wider">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800/40">
            {SYSTEMS.map(sys => {
              const Icon = sys.icon;
              return (
                <tr key={sys.path} className="hover:bg-gray-800/20 transition-colors">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <Icon size={14} className={sys.active ? 'text-blue-400' : 'text-gray-600'} />
                      <span className={`text-xs font-medium ${sys.active ? 'text-gray-200' : 'text-gray-600'}`}>
                        {sys.label}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1.5 text-xs ${sys.active ? 'text-emerald-400' : 'text-gray-600'}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${sys.active ? 'bg-emerald-400' : 'bg-gray-600'}`} />
                      {sys.active ? 'Active' : 'Planned'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-500 font-mono">{sys.service}</td>
                  <td className="px-4 py-3 text-right">
                    {sys.active ? (
                      <button
                        onClick={() => navigate(sys.path)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 text-xs transition-colors border border-blue-500/20"
                      >
                        Open
                        <ExternalLink size={10} />
                      </button>
                    ) : (
                      <span className="text-xs text-gray-700">Soon</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
