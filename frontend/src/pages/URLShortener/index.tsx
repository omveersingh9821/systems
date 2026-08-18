import { useLocation, Navigate } from 'react-router-dom';
import { Link } from 'lucide-react';
import Docs from './components/Docs';

function Overview() {
  return (
    <div className="flex flex-col items-center justify-center h-full py-24 text-center px-6">
      <div className="w-16 h-16 rounded-2xl bg-emerald-600/10 border border-emerald-500/20 flex items-center justify-center mb-4">
        <Link size={28} className="text-emerald-400" />
      </div>
      <h2 className="text-lg font-semibold text-gray-200 mb-2">URL Shortener</h2>
      <p className="text-gray-500 text-sm max-w-sm">
        Coming soon — high-throughput URL shortening with custom aliases, expiry, and click analytics.
        See the <span className="text-emerald-400">Docs</span> tab for the full system design.
      </p>
    </div>
  );
}

export default function URLShortenerPage() {
  const location = useLocation();
  const sub = location.pathname.split('/')[2]; // '' | 'docs'

  if (sub === 'docs') {
    return (
      <div className="flex-1 overflow-y-auto p-6 h-full">
        <Docs />
      </div>
    );
  }

  // Redirect bare /url-shortener → /url-shortener/overview
  if (!sub) return <Navigate to="/url-shortener/overview" replace />;

  return <Overview />;
}
