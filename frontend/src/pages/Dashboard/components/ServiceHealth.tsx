import { useEffect, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';

interface ServiceDef {
  label: string;
  url: string;
}

const SERVICES: ServiceDef[] = [
  { label: 'Auth Service',    url: 'http://localhost:3003/health' },
  { label: 'Dropbox Service', url: 'http://localhost:3002/health' },
];

type HealthStatus = 'checking' | 'healthy' | 'unreachable';

interface ServiceState {
  status: HealthStatus;
  latency?: number;
}

async function ping(url: string): Promise<{ ok: boolean; latency: number }> {
  const t0 = Date.now();
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    return { ok: res.ok, latency: Date.now() - t0 };
  } catch {
    return { ok: false, latency: Date.now() - t0 };
  }
}

const DOT: Record<HealthStatus, string> = {
  checking:    'bg-gray-500 animate-pulse',
  healthy:     'bg-emerald-400',
  unreachable: 'bg-red-500',
};

const LABEL: Record<HealthStatus, { text: string; cls: string }> = {
  checking:    { text: 'Checking…', cls: 'text-gray-500' },
  healthy:     { text: 'Healthy',   cls: 'text-emerald-400' },
  unreachable: { text: 'Unreachable', cls: 'text-red-400' },
};

export default function ServiceHealth() {
  const [states, setStates] = useState<Record<string, ServiceState>>(
    Object.fromEntries(SERVICES.map(s => [s.label, { status: 'checking' }]))
  );
  const [checking, setChecking] = useState(false);

  const checkAll = async () => {
    setChecking(true);
    setStates(Object.fromEntries(SERVICES.map(s => [s.label, { status: 'checking' }])));
    await Promise.all(
      SERVICES.map(async svc => {
        const { ok, latency } = await ping(svc.url);
        setStates(prev => ({
          ...prev,
          [svc.label]: { status: ok ? 'healthy' : 'unreachable', latency },
        }));
      })
    );
    setChecking(false);
  };

  useEffect(() => { checkAll(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800">
        <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Service Health</h3>
        <button
          onClick={checkAll}
          disabled={checking}
          className="p-1 rounded hover:bg-gray-800 text-gray-500 hover:text-gray-300 transition-colors disabled:opacity-40"
          title="Refresh"
        >
          <RefreshCw size={12} className={checking ? 'animate-spin' : ''} />
        </button>
      </div>

      <div className="divide-y divide-gray-800/60">
        {SERVICES.map(svc => {
          const state = states[svc.label] ?? { status: 'checking' };
          const lbl = LABEL[state.status];
          return (
            <div key={svc.label} className="flex items-center gap-3 px-4 py-3">
              <span className={`w-2 h-2 rounded-full flex-shrink-0 ${DOT[state.status]}`} />
              <span className="text-xs text-gray-300 flex-1">{svc.label}</span>
              <span className={`text-xs font-medium ${lbl.cls}`}>{lbl.text}</span>
              {state.latency !== undefined && state.status === 'healthy' && (
                <span className="text-[10px] text-gray-600">{state.latency}ms</span>
              )}
            </div>
          );
        })}
      </div>

      <div className="px-4 py-2.5 border-t border-gray-800">
        <p className="text-[10px] text-gray-700">Health checked via <code className="text-gray-600">/health</code> endpoint</p>
      </div>
    </div>
  );
}
