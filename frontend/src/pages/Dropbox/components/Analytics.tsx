import { useEffect, useState } from 'react';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { HardDrive, Files, CheckCircle2, XCircle, Loader2, Database, PauseCircle } from 'lucide-react';
import { analytics as analyticsApi } from '../../../services/dropboxApi';

// ── types ─────────────────────────────────────────────────────────────────────

interface AnalyticsData {
  summary: {
    totalFiles: number;
    totalSize: number;
    completedFiles: number;
    completedSize: number;
    failedCount: number;
    pausedCount: number;
    uploadingCount: number;
  };
  byStatus: { status: string; count: number }[];
  byType: { type: string; count: number; size: number }[];
  uploadTrend: { date: string; label: string; count: number; size: number }[];
  buckets: { logical: string; bucketName: string; fileCount: number; totalSize: number }[];
}

// ── palette ───────────────────────────────────────────────────────────────────

const TYPE_COLORS: Record<string, string> = {
  Images:    '#3b82f6',
  Videos:    '#8b5cf6',
  Audio:     '#ec4899',
  Documents: '#f59e0b',
  Archives:  '#10b981',
  Other:     '#6b7280',
};

const STATUS_COLORS: Record<string, string> = {
  COMPLETED:  '#10b981',
  UPLOADING:  '#3b82f6',
  PAUSED:     '#f59e0b',
  PROCESSING: '#8b5cf6',
  FAILED:     '#ef4444',
  PENDING:    '#6b7280',
  CANCELLED:  '#374151',
};

// ── formatters ────────────────────────────────────────────────────────────────

function formatBytes(bytes: number, compact = false): string {
  if (!bytes || bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return compact ? `${(bytes / 1024).toFixed(0)}K` : `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return compact ? `${(bytes / (1024 * 1024)).toFixed(1)}M` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return compact ? `${(bytes / (1024 * 1024 * 1024)).toFixed(1)}G` : `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

// ── custom tooltip ────────────────────────────────────────────────────────────

interface TooltipEntry {
  name: string;
  value: number;
  color?: string;
  fill?: string;
  dataKey?: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string;
  valueFormatter?: (val: number, key: string) => string;
}

function CustomTooltip({ active, payload, label, valueFormatter }: CustomTooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-gray-800/95 border border-gray-600 rounded-lg px-3 py-2.5 shadow-2xl text-xs backdrop-blur-sm">
      {label && <p className="text-gray-400 font-medium mb-1.5 border-b border-gray-700 pb-1">{label}</p>}
      {payload.map((entry, i) => (
        <div key={i} className="flex items-center gap-2 mt-1">
          <span
            className="w-2 h-2 rounded-full flex-shrink-0"
            style={{ background: entry.color || entry.fill || '#6b7280' }}
          />
          <span className="text-gray-400">{entry.name}:</span>
          <span className="text-gray-100 font-medium">
            {valueFormatter
              ? valueFormatter(entry.value, entry.dataKey || '')
              : entry.value}
          </span>
        </div>
      ))}
    </div>
  );
}

// ── stat card ─────────────────────────────────────────────────────────────────

interface StatCardProps {
  icon: React.ElementType;
  label: string;
  value: string;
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
        <p className="text-xs text-gray-500 mb-0.5">{label}</p>
        <p className="text-lg font-semibold text-gray-100 leading-tight">{value}</p>
        {sub && <p className="text-xs text-gray-500 mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

// ── main ──────────────────────────────────────────────────────────────────────

export default function Analytics() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    analyticsApi.get()
      .then(setData)
      .catch((e: any) => setError(e.message || 'Failed to load analytics'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 size={24} className="animate-spin text-gray-600" />
      </div>
    );
  }

  if (error || !data) {
    return <div className="text-center py-20 text-red-400 text-sm">{error || 'No data'}</div>;
  }

  const { summary, byType, byStatus, uploadTrend, buckets } = data;

  const trendTooltipFmt = (val: number, key: string) =>
    key === 'size' ? formatBytes(val) : String(val);

  const typeTooltipFmt = (val: number, key: string) =>
    key === 'size' ? formatBytes(val) : String(val);

  return (
    <div className="p-4 md:p-6 space-y-6">
      <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">Storage Analytics</h2>

      {/* ── Summary cards ──────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        <StatCard
          icon={Files}
          label="Total Files"
          value={String(summary.totalFiles)}
          sub={`${summary.completedFiles} completed`}
          color="bg-blue-500/10 text-blue-400"
        />
        <StatCard
          icon={HardDrive}
          label="Total Stored"
          value={formatBytes(summary.completedSize)}
          sub={`of ${formatBytes(summary.totalSize)} initiated`}
          color="bg-emerald-500/10 text-emerald-400"
        />
        <StatCard
          icon={CheckCircle2}
          label="Succeeded"
          value={String(summary.completedFiles)}
          sub={summary.totalFiles
            ? `${Math.round((summary.completedFiles / summary.totalFiles) * 100)}% success rate`
            : '—'}
          color="bg-emerald-500/10 text-emerald-400"
        />
        <StatCard
          icon={PauseCircle}
          label="Paused"
          value={String(summary.pausedCount)}
          sub={`${summary.uploadingCount} uploading now`}
          color="bg-yellow-500/10 text-yellow-400"
        />
        <StatCard
          icon={XCircle}
          label="Failed"
          value={String(summary.failedCount)}
          sub="upload errors"
          color="bg-red-500/10 text-red-400"
        />
      </div>

      {/* ── S3 Bucket cards ──────────────────────────────────────────────── */}
      {buckets.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">S3 Buckets</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {buckets.map(b => (
              <div key={b.logical} className="bg-gray-900 border border-gray-800 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-1">
                  <Database size={14} className="text-blue-400" />
                  <span className="text-sm font-medium text-gray-200">{b.logical}</span>
                </div>
                <p className="text-xs text-gray-500 truncate mb-3">{b.bucketName}</p>
                <div className="grid grid-cols-2 gap-2 mb-3">
                  <div>
                    <p className="text-[10px] text-gray-600 uppercase tracking-wider">Files</p>
                    <p className="text-sm font-semibold text-gray-200">{b.fileCount}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-gray-600 uppercase tracking-wider">Size</p>
                    <p className="text-sm font-semibold text-gray-200">{formatBytes(b.totalSize)}</p>
                  </div>
                </div>
                <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
                  <div className="h-full bg-blue-500 rounded-full" style={{ width: '100%' }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Charts 2-col grid ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

        {/* Upload trend – line */}
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
          <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-4">
            Uploads per day (last 14 days)
          </h3>
          <ResponsiveContainer width="100%" height={210}>
            <LineChart data={uploadTrend} margin={{ top: 4, right: 12, bottom: 0, left: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: '#6b7280' }}
                tickLine={false}
                axisLine={false}
                interval="preserveStartEnd"
              />
              <YAxis
                tick={{ fontSize: 10, fill: '#6b7280' }}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
                width={28}
              />
              <Tooltip
                content={<CustomTooltip valueFormatter={trendTooltipFmt} />}
                cursor={{ stroke: '#374151', strokeWidth: 1 }}
              />
              <Line
                type="monotone"
                dataKey="count"
                name="Files"
                stroke="#3b82f6"
                strokeWidth={2}
                dot={{ r: 3, fill: '#3b82f6', strokeWidth: 0 }}
                activeDot={{ r: 5, fill: '#3b82f6', stroke: '#1d4ed8', strokeWidth: 2 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Data per day – bar */}
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
          <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-4">
            Data uploaded per day
          </h3>
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={uploadTrend} margin={{ top: 4, right: 12, bottom: 0, left: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: '#6b7280' }}
                tickLine={false}
                axisLine={false}
                interval="preserveStartEnd"
              />
              <YAxis
                tick={{ fontSize: 10, fill: '#6b7280' }}
                tickLine={false}
                axisLine={false}
                width={42}
                tickFormatter={(v) => formatBytes(v, true)}
              />
              <Tooltip
                content={<CustomTooltip valueFormatter={trendTooltipFmt} />}
                cursor={{ fill: 'rgba(99,102,241,0.06)' }}
              />
              <Bar dataKey="size" name="Size" fill="#6366f1" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Storage by type – horizontal bar */}
        {byType.length > 0 && (
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
            <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-4">
              Storage by file type
            </h3>
            <ResponsiveContainer width="100%" height={Math.max(180, byType.length * 40)}>
              <BarChart
                data={byType}
                layout="vertical"
                margin={{ top: 0, right: 16, bottom: 0, left: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 10, fill: '#6b7280' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => formatBytes(v, true)}
                  width={42}
                />
                <YAxis
                  dataKey="type"
                  type="category"
                  tick={{ fontSize: 11, fill: '#9ca3af' }}
                  tickLine={false}
                  axisLine={false}
                  width={72}
                />
                <Tooltip
                  content={<CustomTooltip valueFormatter={typeTooltipFmt} />}
                  cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                />
                <Bar dataKey="size" name="Size" radius={[0, 3, 3, 0]}>
                  {byType.map((entry) => (
                    <Cell key={entry.type} fill={TYPE_COLORS[entry.type] || '#6b7280'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* By status – donut */}
        {byStatus.length > 0 && (
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
            <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-4">
              Files by status
            </h3>
            <div className="flex items-center gap-4">
              <div className="flex-shrink-0" style={{ width: 160, height: 160 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={byStatus}
                      dataKey="count"
                      nameKey="status"
                      cx="50%"
                      cy="50%"
                      innerRadius={46}
                      outerRadius={70}
                      paddingAngle={2}
                    >
                      {byStatus.map((entry) => (
                        <Cell key={entry.status} fill={STATUS_COLORS[entry.status] || '#6b7280'} />
                      ))}
                    </Pie>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0];
                        return (
                          <div className="bg-gray-800/95 border border-gray-600 rounded-lg px-3 py-2 text-xs shadow-2xl">
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full" style={{ background: d.payload.fill || STATUS_COLORS[d.name as string] }} />
                              <span className="text-gray-300 font-medium">{d.name}</span>
                              <span className="text-gray-100 font-semibold">{d.value}</span>
                            </div>
                          </div>
                        );
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              {/* Legend */}
              <div className="flex flex-col gap-2 flex-1 min-w-0">
                {byStatus.map(({ status, count }) => (
                  <div key={status} className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                      style={{ background: STATUS_COLORS[status] || '#6b7280' }}
                    />
                    <span className="text-xs text-gray-400 flex-1 truncate">{status}</span>
                    <span className="text-xs font-medium text-gray-300">{count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
