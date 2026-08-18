import { Server, ArrowRight, ArrowDown, Layers, Zap, ShieldCheck, Clock, BarChart2 } from 'lucide-react';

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
    PUT:    'text-purple-400 bg-purple-500/10',
  };
  return (
    <div className="flex items-start gap-3 px-4 py-2.5 hover:bg-gray-800/30 border-b border-gray-800/60 transition-colors">
      <span className={`text-[10px] font-bold font-mono px-1.5 py-0.5 rounded w-14 text-center flex-shrink-0 ${mc[method] ?? 'text-gray-400 bg-gray-800'}`}>{method}</span>
      <span className="font-mono text-xs text-gray-300 flex-shrink-0 w-60">{path}</span>
      <span className="text-xs text-gray-500 flex-1">{desc}</span>
      {planned && <span className="text-[10px] text-amber-600 px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20 flex-shrink-0">planned</span>}
      {!auth && <span className="text-[10px] text-gray-600 px-1.5 py-0.5 rounded bg-gray-800 flex-shrink-0">public</span>}
    </div>
  );
}

// Visual: token bucket diagram
function TokenBucketViz() {
  const filled = 7;
  const total = 10;
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="border border-amber-500/30 rounded-lg p-3 w-36">
        <p className="text-[10px] text-amber-400 text-center mb-2 font-semibold">Token Bucket</p>
        <div className="grid grid-cols-5 gap-1">
          {Array.from({ length: total }).map((_, i) => (
            <div key={i} className={`w-4 h-4 rounded ${i < filled ? 'bg-amber-500/60' : 'bg-gray-800'}`} />
          ))}
        </div>
        <p className="text-[10px] text-gray-500 text-center mt-2">{filled}/{total} tokens</p>
      </div>
      <p className="text-[10px] text-gray-600">refills at 2 tokens/sec</p>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function RateLimiterDocs() {
  return (
    <div className="max-w-5xl mx-auto space-y-10 pb-12">

      {/* Hero */}
      <div className="bg-gradient-to-br from-purple-600/10 to-rose-600/10 border border-gray-800 rounded-2xl p-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-purple-600/20 border border-purple-500/30 flex items-center justify-center flex-shrink-0">
            <ShieldCheck size={22} className="text-purple-400" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h1 className="text-lg font-bold text-gray-100">Rate Limiter Service</h1>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">Planned</span>
            </div>
            <p className="text-sm text-gray-400 leading-relaxed">
              Distributed rate limiting middleware service supporting multiple algorithms (Token Bucket, Sliding Window, Fixed Window, Leaky Bucket). Configurable per-route, per-user, and per-IP using Redis atomic operations.
            </p>
            <div className="flex flex-wrap gap-2 mt-3">
              {['Node.js', 'TypeScript', 'Express', 'Redis', 'Lua Scripts', 'JWT Auth'].map(t => (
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
            <FlowBox label="Client" sub="Any HTTP Client" color="gray" />
            <Arr />
            <FlowBox label="Rate Limiter Middleware" sub="Express / Port 3005" color="purple" />
            <Arr />
            <FlowBox label="Redis" sub="Atomic Counters" color="rose" />
          </div>
          <div className="flex items-center justify-center mb-4">
            <div className="h-px w-20 bg-gray-800" />
            <span className="text-xs text-gray-600 px-3">→ passes through to</span>
            <div className="h-px w-20 bg-gray-800" />
          </div>
          <div className="flex items-center justify-center gap-2 flex-wrap">
            <FlowBox label="Dropbox Service" sub=":3002" color="blue" />
            <Arr />
            <FlowBox label="Auth Service" sub=":3003" color="emerald" />
            <Arr />
            <FlowBox label="URL Shortener" sub=":3004" color="amber" />
          </div>

          <div className="border-t border-gray-800 pt-4 mt-4">
            <p className="text-xs text-gray-400 leading-relaxed">
              The Rate Limiter acts as a <span className="text-white">proxy middleware layer</span> in front of all backend services. Every incoming request is checked against Redis-backed counters before being forwarded. Operates independently — services don't need code changes.
            </p>
          </div>
        </Card>
      </Section>

      {/* Algorithms */}
      <Section icon={Zap} title="Rate Limiting Algorithms" color="purple">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

          {/* Token Bucket */}
          <Card>
            <div className="flex items-start justify-between mb-3">
              <p className="text-xs font-semibold text-amber-400 uppercase tracking-wider">Token Bucket</p>
              <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">Recommended</span>
            </div>
            <div className="flex gap-4">
              <TokenBucketViz />
              <div className="text-xs text-gray-400 space-y-1.5 flex-1">
                <p>Bucket holds <span className="text-gray-200">N tokens</span>. Each request consumes 1 token. Tokens refill at a constant rate.</p>
                <p className="text-gray-300 font-medium mt-2">Pros</p>
                <p>Allows bursting up to bucket capacity. Smooth on average.</p>
                <p className="text-gray-300 font-medium mt-2">Cons</p>
                <p>Slightly complex state (tokens + last-refill time).</p>
                <div className="mt-2 p-2 rounded bg-gray-800 font-mono text-[10px] text-gray-400">
                  <p>capacity: 10 tokens</p>
                  <p>refillRate: 2 tokens/sec</p>
                </div>
              </div>
            </div>
          </Card>

          {/* Sliding Window */}
          <Card>
            <p className="text-xs font-semibold text-blue-400 uppercase tracking-wider mb-3">Sliding Window Counter</p>
            <div className="text-xs text-gray-400 space-y-2">
              <p>Combines <span className="text-gray-200">Fixed Window</span> simplicity with <span className="text-gray-200">smoothing</span>. Calculates weighted count from current + previous windows.</p>
              <div className="flex gap-2 items-center my-2">
                <div className="flex-1 p-2 rounded bg-gray-800 text-center">
                  <p className="text-[10px] text-gray-500">Prev window</p>
                  <p className="text-gray-200 font-bold text-lg">45</p>
                  <p className="text-[10px] text-gray-600">× 0.3 weight</p>
                </div>
                <span className="text-gray-600 text-lg">+</span>
                <div className="flex-1 p-2 rounded bg-blue-600/10 border border-blue-500/20 text-center">
                  <p className="text-[10px] text-gray-500">Curr window</p>
                  <p className="text-blue-300 font-bold text-lg">20</p>
                  <p className="text-[10px] text-gray-600">× 1.0 weight</p>
                </div>
                <span className="text-gray-600">=</span>
                <div className="flex-1 p-2 rounded text-center">
                  <p className="text-[10px] text-gray-500">Effective</p>
                  <p className="text-gray-200 font-bold text-lg">33.5</p>
                  <p className="text-[10px] text-gray-600">/ 100 limit</p>
                </div>
              </div>
              <p className="text-gray-300 font-medium">Pros:</p><p>No spike at window boundary. Low memory.</p>
              <p className="text-gray-300 font-medium">Cons:</p><p>Approximate (not exact count).</p>
            </div>
          </Card>

          {/* Fixed Window */}
          <Card>
            <p className="text-xs font-semibold text-emerald-400 uppercase tracking-wider mb-3">Fixed Window Counter</p>
            <div className="text-xs text-gray-400 space-y-2">
              <p>Simplest algorithm. Count requests in discrete time windows. Reset counter at window boundary.</p>
              <div className="flex gap-1 items-end my-3">
                {[20, 85, 30, 95, 45, 10, 72].map((h, i) => (
                  <div key={i} className="flex-1 flex flex-col items-center gap-1">
                    <div
                      className={`w-full rounded-t ${h > 80 ? 'bg-rose-500/60' : 'bg-emerald-500/30'}`}
                      style={{ height: `${h * 0.6}px` }}
                    />
                    <span className="text-[8px] text-gray-700">{i + 1}s</span>
                  </div>
                ))}
              </div>
              <p className="text-rose-400 text-[10px]">↑ Spike at boundary — 2× limit possible</p>
              <p className="text-gray-300 font-medium mt-1">Pros:</p><p>Simple. O(1) Redis INCR/EXPIRE.</p>
              <p className="text-gray-300 font-medium">Cons:</p><p>Boundary spike allows 2× limit in a short burst.</p>
            </div>
          </Card>

          {/* Leaky Bucket */}
          <Card>
            <p className="text-xs font-semibold text-purple-400 uppercase tracking-wider mb-3">Leaky Bucket</p>
            <div className="text-xs text-gray-400 space-y-2">
              <p>Requests enter a queue (bucket). Processed at a fixed output rate. Overflow requests are rejected.</p>
              <div className="flex items-start gap-3 my-3">
                <div className="flex flex-col items-center gap-1">
                  <div className="w-16 border-l-2 border-r-2 border-t-2 border-purple-500/40 rounded-t-lg p-2 space-y-1">
                    {[1,2,3].map(i => <div key={i} className="h-1.5 bg-purple-500/40 rounded" />)}
                  </div>
                  <div className="w-4 h-3 border-l-2 border-r-2 border-b-2 border-purple-500/40 rounded-b" />
                  <div className="text-[10px] text-purple-400">queue</div>
                </div>
                <div className="text-xs text-gray-500 space-y-1.5">
                  <p>Incoming: <span className="text-gray-300">any rate</span></p>
                  <p>Queue capacity: <span className="text-gray-300">N requests</span></p>
                  <p>Output rate: <span className="text-gray-300">fixed (e.g. 10/sec)</span></p>
                  <p>Overflow: <span className="text-rose-400">429 rejected</span></p>
                </div>
              </div>
              <p className="text-gray-300 font-medium">Pros:</p><p>Smooths output rate. Good for downstream protection.</p>
              <p className="text-gray-300 font-medium">Cons:</p><p>High latency for queued requests.</p>
            </div>
          </Card>
        </div>

        <Card className="mt-4">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Algorithm Comparison</p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-gray-800">
                  {['Algorithm', 'Memory', 'Accuracy', 'Burst Friendly', 'Complexity', 'Best For'].map(h => (
                    <th key={h} className="text-left py-2 pr-4 text-gray-500 font-semibold uppercase text-[10px] tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/60">
                {[
                  ['Token Bucket', 'Low', 'Exact', '✓ Yes', 'Medium', 'APIs, General use'],
                  ['Sliding Window', 'Low', 'Approx.', '~ Partial', 'Low', 'Web APIs'],
                  ['Fixed Window', 'Very Low', 'Exact*', '✓ Burst risk', 'Very Low', 'Simple limits'],
                  ['Leaky Bucket', 'High', 'Exact', '✗ No', 'Medium', 'Downstream protection'],
                ].map(([algo, ...rest]) => (
                  <tr key={algo} className="hover:bg-gray-800/30 transition-colors">
                    <td className="py-2 pr-4 font-medium text-gray-200">{algo}</td>
                    {rest.map((v, i) => (
                      <td key={i} className={`py-2 pr-4 ${v === '✓ Yes' ? 'text-emerald-400' : v === '✗ No' ? 'text-rose-400' : 'text-gray-400'}`}>{v}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </Section>

      {/* Request Flow */}
      <Section icon={Clock} title="Request Flow" color="emerald">
        <Card>
          <div className="flex flex-col md:flex-row items-center gap-2 flex-wrap justify-center">
            <FlowBox label="Incoming Request" sub="Any client" color="gray" />
            <Arr />
            <FlowBox label="Extract Key" sub="IP / userId / API key" color="purple" />
            <Arr />
            <FlowBox label="Redis: Check Limit" sub="Lua script (atomic)" color="rose" />
          </div>
          <div className="flex justify-center my-4">
            <div className="flex gap-8">
              <div className="flex flex-col items-center gap-2">
                <span className="text-[10px] text-emerald-400 font-semibold">ALLOWED</span>
                <Arr dir="down" />
                <FlowBox label="Forward Request" sub="proxy to backend" color="emerald" />
                <Arr dir="down" />
                <FlowBox label="200 OK" color="gray" />
              </div>
              <div className="flex flex-col items-center gap-2">
                <span className="text-[10px] text-rose-400 font-semibold">RATE LIMITED</span>
                <Arr dir="down" />
                <FlowBox label="429 Too Many Requests" color="rose" />
                <div className="mt-2 p-2 rounded bg-gray-800 font-mono text-[10px] text-gray-400 w-48 text-center">
                  <p>Retry-After: 30</p>
                  <p>X-RateLimit-Limit: 100</p>
                  <p>X-RateLimit-Remaining: 0</p>
                </div>
              </div>
            </div>
          </div>
          <div className="border-t border-gray-800 pt-4 mt-2">
            <p className="text-xs text-gray-500 font-semibold uppercase tracking-wider mb-2">Redis Lua Script (Atomic)</p>
            <div className="bg-gray-950 rounded-lg p-3 font-mono text-[10px] text-gray-400 overflow-x-auto">
              <p className="text-gray-600 mb-1">-- Sliding window implementation (atomic)</p>
              <p><span className="text-purple-400">local</span> key = KEYS[1]</p>
              <p><span className="text-purple-400">local</span> now = tonumber(ARGV[1])</p>
              <p><span className="text-purple-400">local</span> window = tonumber(ARGV[2])</p>
              <p><span className="text-purple-400">local</span> limit = tonumber(ARGV[3])</p>
              <p className="mt-1"><span className="text-blue-400">redis.call</span>(<span className="text-emerald-400">'ZREMRANGEBYSCORE'</span>, key, <span className="text-emerald-400">'-inf'</span>, now - window)</p>
              <p><span className="text-purple-400">local</span> count = <span className="text-blue-400">redis.call</span>(<span className="text-emerald-400">'ZCARD'</span>, key)</p>
              <p><span className="text-purple-400">if</span> count &lt; limit <span className="text-purple-400">then</span></p>
              <p className="pl-4"><span className="text-blue-400">redis.call</span>(<span className="text-emerald-400">'ZADD'</span>, key, now, now)</p>
              <p className="pl-4"><span className="text-purple-400">return</span> <span className="text-amber-400">1</span></p>
              <p><span className="text-purple-400">end</span></p>
              <p><span className="text-purple-400">return</span> <span className="text-rose-400">0</span></p>
            </div>
          </div>
        </Card>
      </Section>

      {/* Configuration */}
      <Section icon={Server} title="Configuration Schema" color="amber">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <p className="text-xs font-semibold text-amber-400 uppercase tracking-wider mb-3">Rule Configuration</p>
            <div className="bg-gray-950 rounded-lg p-3 font-mono text-[10px] text-gray-400 overflow-x-auto">
              <p>{'{'}</p>
              <p className="pl-3"><span className="text-blue-400">"rules"</span>: {'['}</p>
              <p className="pl-6">{'{'}</p>
              <p className="pl-9"><span className="text-blue-400">"name"</span>: <span className="text-emerald-400">"api-global"</span>,</p>
              <p className="pl-9"><span className="text-blue-400">"route"</span>: <span className="text-emerald-400">"/api/*"</span>,</p>
              <p className="pl-9"><span className="text-blue-400">"algorithm"</span>: <span className="text-emerald-400">"sliding-window"</span>,</p>
              <p className="pl-9"><span className="text-blue-400">"keyBy"</span>: <span className="text-emerald-400">"ip"</span>,</p>
              <p className="pl-9"><span className="text-blue-400">"limit"</span>: <span className="text-amber-400">100</span>,</p>
              <p className="pl-9"><span className="text-blue-400">"windowMs"</span>: <span className="text-amber-400">60000</span></p>
              <p className="pl-6">{'}'},</p>
              <p className="pl-6">{'{'}</p>
              <p className="pl-9"><span className="text-blue-400">"name"</span>: <span className="text-emerald-400">"upload"</span>,</p>
              <p className="pl-9"><span className="text-blue-400">"route"</span>: <span className="text-emerald-400">"/uploads/*"</span>,</p>
              <p className="pl-9"><span className="text-blue-400">"algorithm"</span>: <span className="text-emerald-400">"token-bucket"</span>,</p>
              <p className="pl-9"><span className="text-blue-400">"keyBy"</span>: <span className="text-emerald-400">"userId"</span>,</p>
              <p className="pl-9"><span className="text-blue-400">"capacity"</span>: <span className="text-amber-400">10</span>,</p>
              <p className="pl-9"><span className="text-blue-400">"refillRate"</span>: <span className="text-amber-400">2</span></p>
              <p className="pl-6">{'}'}</p>
              <p className="pl-3">{']'}</p>
              <p>{'}'}</p>
            </div>
          </Card>
          <Card>
            <p className="text-xs font-semibold text-purple-400 uppercase tracking-wider mb-3">Response Headers</p>
            <div className="space-y-2 text-xs font-mono">
              {[
                { h: 'X-RateLimit-Limit', desc: 'Max requests allowed in window' },
                { h: 'X-RateLimit-Remaining', desc: 'Requests left in current window' },
                { h: 'X-RateLimit-Reset', desc: 'Unix timestamp when window resets' },
                { h: 'Retry-After', desc: 'Seconds to wait before retry (429 only)' },
              ].map(({ h, desc }) => (
                <div key={h} className="p-2 rounded bg-gray-800/60">
                  <p className="text-emerald-400 text-[10px]">{h}</p>
                  <p className="text-gray-500 text-[10px] mt-0.5">{desc}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 p-3 rounded-lg bg-blue-500/5 border border-blue-500/20">
              <p className="text-xs text-blue-400 font-semibold mb-1">Key Strategies</p>
              <div className="space-y-1 text-xs text-gray-500">
                <p><span className="text-gray-300 font-mono">ip</span> — Global per-IP (unauthenticated)</p>
                <p><span className="text-gray-300 font-mono">userId</span> — Per-user (authenticated)</p>
                <p><span className="text-gray-300 font-mono">apiKey</span> — Per-API-key (service-to-service)</p>
                <p><span className="text-gray-300 font-mono">ip+route</span> — Per-IP per endpoint</p>
              </div>
            </div>
          </Card>
        </div>
      </Section>

      {/* API */}
      <Section icon={BarChart2} title="API Reference" color="rose">
        <Card className="p-0 overflow-hidden">
          <div className="px-4 py-2.5 bg-gray-800/60 border-b border-gray-800">
            <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">Base URL: <span className="text-gray-400 font-mono normal-case">http://localhost:3005/api/v1</span> <span className="text-amber-500">(planned)</span></p>
          </div>
          <div className="px-4 py-2 bg-gray-900/60 border-b border-gray-800">
            <p className="text-[10px] font-bold text-gray-600 uppercase tracking-wider">Rules Management</p>
          </div>
          <ApiRow method="GET" path="/rules" desc="List all rate limit rules" planned />
          <ApiRow method="POST" path="/rules" desc="Create a new rate limit rule" planned />
          <ApiRow method="PUT" path="/rules/:id" desc="Update an existing rule (hot-reload)" planned />
          <ApiRow method="DELETE" path="/rules/:id" desc="Delete a rule" planned />
          <div className="px-4 py-2 bg-gray-900/60 border-b border-gray-800">
            <p className="text-[10px] font-bold text-gray-600 uppercase tracking-wider">Monitoring</p>
          </div>
          <ApiRow method="GET" path="/stats" desc="Per-rule hit/reject counts and current window state" planned />
          <ApiRow method="GET" path="/stats/:key" desc="Current token/count state for a specific client key" planned />
          <ApiRow method="POST" path="/reset/:key" desc="Manually reset rate limit for a key (admin only)" planned />
          <div className="px-4 py-2 bg-gray-900/60 border-b border-gray-800">
            <p className="text-[10px] font-bold text-gray-600 uppercase tracking-wider">Health</p>
          </div>
          <ApiRow method="GET" path="/health" desc="Service health check — includes Redis ping latency" auth={false} planned />
        </Card>
      </Section>
    </div>
  );
}
