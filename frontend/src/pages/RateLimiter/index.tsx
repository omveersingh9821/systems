import { useLocation, Navigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import Docs from './components/Docs';

function Overview() {
  return (
    <div className="flex flex-col items-center justify-center h-full py-24 text-center px-6">
      <div className="w-16 h-16 rounded-2xl bg-purple-600/10 border border-purple-500/20 flex items-center justify-center mb-4">
        <ShieldCheck size={28} className="text-purple-400" />
      </div>
      <h2 className="text-lg font-semibold text-gray-200 mb-2">Rate Limiter</h2>
      <p className="text-gray-500 text-sm max-w-sm">
        Coming soon — distributed rate limiting service with Token Bucket, Sliding Window, and Leaky Bucket algorithms powered by Redis atomic operations.
        See the <span className="text-purple-400">Docs</span> tab for the full system design.
      </p>
    </div>
  );
}

export default function RateLimiterPage() {
  const location = useLocation();
  const sub = location.pathname.split('/')[2]; // '' | 'docs'

  if (sub === 'docs') {
    return (
      <div className="flex-1 overflow-y-auto p-6 h-full">
        <Docs />
      </div>
    );
  }

  // Redirect bare /rate-limiter → /rate-limiter/overview
  if (!sub) return <Navigate to="/rate-limiter/overview" replace />;

  return <Overview />;
}
