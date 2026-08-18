import { Database, Server, Globe, ArrowRight, ArrowDown, Layers, Zap, Link, BarChart2 } from 'lucide-react';

// ── Shared building blocks ────────────────────────────────────────────────────

function Section({ icon: Icon, title, color = 'blue', children }: {
  icon: React.ElementType; title: string; color?: string; children: React.ReactNode;
}) {
  const colors: Record<string, string> = {
    blue:   'bg-blue-500/10 text-blue-400 border-blue-500/20',
    purple: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
    emerald:'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    amber:  'bg-amber-500/10 text-amber-400 border-amber-500/20',
    rose:   'bg-rose-500/10 text-rose-400 border-rose-500/20',
  };
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className={`w-8 h-8 rounded-lg border flex items-center justify-center ${colors[color]}`}>
          <Icon size={15} />
        </div>
        <h2 className="text-sm font-semibold text-gray-200 uppercase tracking-wider">{title}</h2>
      </div>
      {children}
    </div>
  );
}

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-gray-900 border border-gray-800 rounded-xl p-5 ${className}`}>
      {children}
    </div>
  );
}

function SchemaModel({ name, color, fields }: {
  name: string; color: string;
  fields: { name: string; type: string; desc: string; optional?: boolean }[];
}) {
  const header: Record<string, string> = {
    blue:   'bg-blue-600/20 text-blue-300 border-blue-500/30',
    purple: 'bg-purple-600/20 text-purple-300 border-purple-500/30',
    emerald:'bg-emerald-600/20 text-emerald-300 border-emerald-500/30',
    amber:  'bg-amber-600/20 text-amber-300 border-amber-500/30',
    rose:   'bg-rose-600/20 text-rose-300 border-rose-500/30',
  };
  return (
    <div className="border border-gray-800 rounded-xl overflow-hidden">
      <div className={`px-4 py-2.5 border-b border-gray-800 ${header[color]}`}>
        <span className="text-xs font-bold uppercase tracking-wider">{name}</span>
      </div>
      <div className="divide-y divide-gray-800/60">
        {fields.map(f => (
          <div key={f.name} className="flex items-start gap-3 px-4 py-2.5 hover:bg-gray-800/30 transition-colors">
            <span className="font-mono text-xs text-gray-200 w-28 flex-shrink-0">{f.name}{f.optional ? '?' : ''}</span>
            <span className="font-mono text-[10px] text-purple-400 bg-purple-500/10 px-1.5 py-0.5 rounded flex-shrink-0">{f.type}</span>
            <span className="text-xs text-gray-500">{f.desc}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function FlowBox({ label, sub, color = 'blue' }: { label: string; sub?: string; color?: string }) {
  const colors: Record<string, string> = {
    blue:   'bg-blue-600/10 border-blue-500/30 text-blue-300',
    purple: 'bg-purple-600/10 border-purple-500/30 text-purple-300',
    emerald:'bg-emerald-600/10 border-emerald-500/30 text-emerald-300',
    amber:  'bg-amber-600/10 border-amber-500/30 text-amber-300',
    gray:   'bg-gray-800 border-gray-700 text-gray-300',
    rose:   'bg-rose-600/10 border-rose-500/30 text-rose-300',
  };
  return (
    <div className={`border rounded-lg px-3 py-2 text-center ${colors[color]}`}>
      <div className="text-xs font-semibold">{label}</div>
      {sub && <div className="text-[10px] opacity-60 mt-0.5">{sub}</div>}
    </div>
  );
}

function Arr({ dir = 'right' }: { dir?: 'right' | 'down' }) {
  if (dir === 'down') return (
    <div className="flex flex-col items-center gap-0.5 my-1">
      <div className="w-px h-3 bg-gray-700" />
      <ArrowDown size={10} className="text-gray-600" />
    </div>
  );
  return (
    <div className="flex items-center gap-0.5 mx-1">
      <div className="h-px w-4 bg-gray-700" />
      <ArrowRight size={10} className="text-gray-600" />
    </div>
  );
}

function ApiRow({ method, path, desc, auth = true, planned }: { method: string; path: string; desc: string; auth?: boolean; planned?: boolean }) {
  const mc: Record<string, string> = {
    GET:    'text-emerald-400 bg-emerald-500/10',
    POST:   'text-blue-400 bg-blue-500/10',
    DELETE: 'text-rose-400 bg-rose-500/10',
  };
  return (
    <div className="flex items-start gap-3 px-4 py-2.5 hover:bg-gray-800/30 border-b border-gray-800/60 transition-colors">
      <span className={`text-[10px] font-bold font-mono px-1.5 py-0.5 rounded w-14 text-center flex-shrink-0 ${mc[method] ?? 'text-gray-400 bg-gray-800'}`}>{method}</span>
      <span className="font-mono text-xs text-gray-300 flex-shrink-0 w-56">{path}</span>
      <span className="text-xs text-gray-500 flex-1">{desc}</span>
      {planned && <span className="text-[10px] text-amber-600 px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20 flex-shrink-0">planned</span>}
      {!auth && <span className="text-[10px] text-gray-600 px-1.5 py-0.5 rounded bg-gray-800 flex-shrink-0">public</span>}
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function URLShortenerDocs() {
  return (
    <div className="max-w-5xl mx-auto space-y-10 pb-12">

      {/* Hero */}
      <div className="bg-gradient-to-br from-emerald-600/10 to-blue-600/10 border border-gray-800 rounded-2xl p-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-600/20 border border-emerald-500/30 flex items-center justify-center flex-shrink-0">
            <Link size={22} className="text-emerald-400" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h1 className="text-lg font-bold text-gray-100">URL Shortener Service</h1>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">Planned</span>
            </div>
            <p className="text-sm text-gray-400 leading-relaxed">
              High-throughput URL shortening system with custom aliases, expiry, click analytics, and QR code generation. Designed for millions of redirects per day using Redis caching and horizontal scaling.
            </p>
            <div className="flex flex-wrap gap-2 mt-3">
              {['Node.js', 'TypeScript', 'Express', 'MongoDB', 'Redis', 'NanoID', 'JWT Auth'].map(t => (
                <span key={t} className="text-[10px] px-2 py-0.5 rounded-full bg-gray-800 text-gray-400 border border-gray-700">{t}</span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Architecture */}
      <Section icon={Layers} title="System Architecture" color="blue">
        <Card>
          <div className="flex items-center justify-center gap-2 flex-wrap mb-6">
            <FlowBox label="Client" sub="Browser / App" color="gray" />
            <Arr />
            <FlowBox label="URL Shortener API" sub="Express / Port 3004" color="blue" />
            <Arr />
            <div className="flex flex-col gap-2">
              <FlowBox label="Redis" sub="URL Cache (TTL)" color="rose" />
              <FlowBox label="MongoDB" sub="urls_db" color="emerald" />
            </div>
          </div>

          <div className="border-t border-gray-800 pt-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-3 rounded-lg bg-blue-500/5 border border-blue-500/20">
                <p className="text-blue-400 font-semibold mb-2">Write Path</p>
                <p className="text-gray-400">Create short URL → generate unique code (NanoID 8 chars) → store in MongoDB → cache in Redis with TTL</p>
              </div>
              <div className="p-3 rounded-lg bg-emerald-500/5 border border-emerald-500/20">
                <p className="text-emerald-400 font-semibold mb-2">Read Path (Hot)</p>
                <p className="text-gray-400">Short code → check Redis cache → if hit: redirect immediately → log click async</p>
              </div>
              <div className="p-3 rounded-lg bg-purple-500/5 border border-purple-500/20">
                <p className="text-purple-400 font-semibold mb-2">Read Path (Cold)</p>
                <p className="text-gray-400">Cache miss → MongoDB lookup → warm Redis → redirect → log click async</p>
              </div>
            </div>
          </div>
        </Card>
      </Section>

      {/* Key Design Decisions */}
      <Section icon={Zap} title="Key Design Decisions" color="amber">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <p className="text-xs font-semibold text-amber-400 uppercase tracking-wider mb-3">Short Code Generation</p>
            <div className="space-y-2 text-xs text-gray-400">
              <p>Uses <span className="text-gray-200 font-mono">NanoID</span> with <span className="text-gray-200">8 alphanumeric chars</span>.</p>
              <p>Collision space: <span className="text-emerald-400">62⁸ = ~218 trillion</span> unique codes.</p>
              <p>Retry on rare collision — checked before insert.</p>
              <p>Custom aliases: user-provided slug (validated unique).</p>
            </div>
          </Card>
          <Card>
            <p className="text-xs font-semibold text-blue-400 uppercase tracking-wider mb-3">Redis Caching Strategy</p>
            <div className="space-y-2 text-xs text-gray-400">
              <p>Key: <span className="font-mono text-gray-200">url:{`{code}`}</span> → value: original URL</p>
              <p>TTL mirrors URL expiry date (or permanent)</p>
              <p>Cache-aside pattern: miss → DB → warm cache</p>
              <p>Invalidated on delete or update</p>
            </div>
          </Card>
          <Card>
            <p className="text-xs font-semibold text-purple-400 uppercase tracking-wider mb-3">Click Analytics</p>
            <div className="space-y-2 text-xs text-gray-400">
              <p>Async write — redirect fires immediately</p>
              <p>Tracks: timestamp, IP, User-Agent, Referrer, Country</p>
              <p>Aggregated per URL for dashboard stats</p>
              <p>Hot-path protected: analytics failures don't block redirects</p>
            </div>
          </Card>
          <Card>
            <p className="text-xs font-semibold text-emerald-400 uppercase tracking-wider mb-3">Expiry Handling</p>
            <div className="space-y-2 text-xs text-gray-400">
              <p>MongoDB TTL index on <span className="font-mono text-gray-200">expiresAt</span> field</p>
              <p>Redis TTL automatically evicts cache entry</p>
              <p>Expired URLs return HTTP 410 Gone</p>
              <p>Max TTL capped at 2 years for free tier</p>
            </div>
          </Card>
        </div>
      </Section>

      {/* Flows */}
      <Section icon={Globe} title="Request Flows" color="emerald">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <p className="text-xs font-semibold text-blue-400 uppercase tracking-wider mb-4">Create Short URL</p>
            <div className="flex flex-col items-center gap-1">
              <FlowBox label="POST /urls" sub="{ longUrl, alias?, expiresAt? }" color="blue" />
              <Arr dir="down" />
              <FlowBox label="Validate URL format" color="gray" />
              <Arr dir="down" />
              <FlowBox label="Generate NanoID code" sub="or use custom alias" color="purple" />
              <Arr dir="down" />
              <FlowBox label="Check uniqueness" sub="MongoDB + Redis" color="gray" />
              <Arr dir="down" />
              <FlowBox label="Save to MongoDB" sub="URL document" color="emerald" />
              <Arr dir="down" />
              <FlowBox label="Warm Redis cache" sub="SET url:{code} with TTL" color="rose" />
              <Arr dir="down" />
              <FlowBox label="Return short URL" sub="{ code, shortUrl, expiresAt }" color="blue" />
            </div>
          </Card>
          <Card>
            <p className="text-xs font-semibold text-emerald-400 uppercase tracking-wider mb-4">Redirect Flow</p>
            <div className="flex flex-col items-center gap-1">
              <FlowBox label="GET /:code" sub="Browser hits short URL" color="gray" />
              <Arr dir="down" />
              <FlowBox label="Redis GET url:{code}" color="rose" />
              <Arr dir="down" />
              <div className="flex gap-4 w-full justify-center">
                <div className="flex flex-col items-center gap-1">
                  <span className="text-[10px] text-emerald-400">Cache HIT</span>
                  <FlowBox label="302 Redirect" sub="immediately" color="emerald" />
                </div>
                <div className="flex flex-col items-center gap-1">
                  <span className="text-[10px] text-amber-400">Cache MISS</span>
                  <FlowBox label="MongoDB lookup" color="amber" />
                </div>
              </div>
              <Arr dir="down" />
              <FlowBox label="Log click async" sub="IP, UA, timestamp" color="purple" />
            </div>
          </Card>
        </div>
      </Section>

      {/* Schema */}
      <Section icon={Database} title="Database Schema" color="purple">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <SchemaModel name="ShortURL" color="blue" fields={[
            { name: '_id', type: 'ObjectId', desc: 'Primary key' },
            { name: 'code', type: 'string', desc: 'Unique short code (NanoID 8 chars)', },
            { name: 'longUrl', type: 'string', desc: 'Original destination URL' },
            { name: 'userId', type: 'string', desc: 'Creator (Google ID, optional for anonymous)', optional: true },
            { name: 'alias', type: 'string', desc: 'Custom slug (unique)', optional: true },
            { name: 'expiresAt', type: 'Date', desc: 'Expiry date (TTL index)', optional: true },
            { name: 'clickCount', type: 'number', desc: 'Total redirect count (denormalized)' },
            { name: 'isActive', type: 'boolean', desc: 'Soft-disable without deleting' },
            { name: 'createdAt', type: 'Date', desc: 'Creation timestamp' },
          ]} />

          <SchemaModel name="Click" color="purple" fields={[
            { name: '_id', type: 'ObjectId', desc: 'Primary key' },
            { name: 'urlId', type: 'ObjectId', desc: 'Reference to ShortURL' },
            { name: 'code', type: 'string', desc: 'Denormalized short code (for fast aggregation)' },
            { name: 'timestamp', type: 'Date', desc: 'Click time (indexed)' },
            { name: 'ip', type: 'string', desc: 'Visitor IP (hashed for privacy)' },
            { name: 'userAgent', type: 'string', desc: 'Browser / device info' },
            { name: 'referrer', type: 'string', desc: 'HTTP Referrer header', optional: true },
            { name: 'country', type: 'string', desc: 'Geo-IP resolved country code', optional: true },
          ]} />
        </div>
        <Card className="mt-4">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Indexes</p>
          <div className="space-y-1.5 text-xs text-gray-500 font-mono">
            <p><span className="text-gray-300">ShortURL.code</span> — unique index (primary lookup)</p>
            <p><span className="text-gray-300">ShortURL.alias</span> — unique sparse index</p>
            <p><span className="text-gray-300">ShortURL.expiresAt</span> — TTL index (MongoDB auto-deletes)</p>
            <p><span className="text-gray-300">Click.urlId + timestamp</span> — compound for analytics queries</p>
          </div>
        </Card>
      </Section>

      {/* API */}
      <Section icon={Server} title="API Reference" color="rose">
        <Card className="p-0 overflow-hidden">
          <div className="px-4 py-2.5 bg-gray-800/60 border-b border-gray-800">
            <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">Base URL: <span className="text-gray-400 font-mono normal-case">http://localhost:3004/api/v1</span> <span className="text-amber-500">(planned)</span></p>
          </div>
          <div className="px-4 py-2 bg-gray-900/60 border-b border-gray-800">
            <p className="text-[10px] font-bold text-gray-600 uppercase tracking-wider">URLs</p>
          </div>
          <ApiRow method="POST" path="/urls" desc="Create a new short URL with optional alias and expiry" planned />
          <ApiRow method="GET" path="/urls" desc="List all URLs created by current user" planned />
          <ApiRow method="GET" path="/urls/:code" desc="Get metadata for a short URL" planned />
          <ApiRow method="DELETE" path="/urls/:code" desc="Deactivate or delete a short URL" planned />
          <div className="px-4 py-2 bg-gray-900/60 border-b border-gray-800">
            <p className="text-[10px] font-bold text-gray-600 uppercase tracking-wider">Redirect (Public)</p>
          </div>
          <ApiRow method="GET" path="/:code" desc="Redirect to original URL — 302 Found (or 410 if expired)" auth={false} planned />
          <div className="px-4 py-2 bg-gray-900/60 border-b border-gray-800">
            <p className="text-[10px] font-bold text-gray-600 uppercase tracking-wider">Analytics</p>
          </div>
          <ApiRow method="GET" path="/urls/:code/analytics" desc="Click count, timeline, top countries, referrers" planned />
        </Card>
      </Section>

      {/* Scalability */}
      <Section icon={BarChart2} title="Scalability Considerations" color="blue">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              title: 'Read Scaling',
              color: 'emerald',
              points: [
                'Redirect endpoint is stateless → horizontal scale',
                'Redis cache absorbs 95%+ of redirect traffic',
                'CDN edge caching for top URLs',
                'Read replicas for analytics queries',
              ],
            },
            {
              title: 'Write Scaling',
              color: 'blue',
              points: [
                'NanoID generation is local (no coordination)',
                'Write to MongoDB primary only',
                'Redis write is async after DB commit',
                'Rate-limit URL creation per user',
              ],
            },
            {
              title: 'Analytics Scaling',
              color: 'purple',
              points: [
                'Click writes are fire-and-forget (async)',
                'Batch inserts for high-traffic URLs',
                'Pre-aggregate daily stats via cron jobs',
                'Separate read replica for analytics',
              ],
            },
          ].map(({ title, color, points }) => (
            <Card key={title}>
              <p className={`text-xs font-semibold uppercase tracking-wider mb-3 ${
                color === 'emerald' ? 'text-emerald-400' : color === 'blue' ? 'text-blue-400' : 'text-purple-400'
              }`}>{title}</p>
              <ul className="space-y-1.5 text-xs text-gray-500">
                {points.map(p => <li key={p} className="flex gap-2"><span className="text-gray-700 flex-shrink-0">•</span>{p}</li>)}
              </ul>
            </Card>
          ))}
        </div>
      </Section>
    </div>
  );
}
