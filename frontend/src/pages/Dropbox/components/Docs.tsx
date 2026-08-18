import { Database, Server, Globe, ArrowRight, ArrowDown, Layers, Zap, HardDrive, FileText } from 'lucide-react';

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
  name: string;
  color: string;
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
            <span className="font-mono text-xs text-gray-200 w-32 flex-shrink-0">{f.name}{f.optional ? '?' : ''}</span>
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

function ApiRow({ method, path, desc, auth = true }: { method: string; path: string; desc: string; auth?: boolean }) {
  const mc: Record<string, string> = {
    GET:    'text-emerald-400 bg-emerald-500/10',
    POST:   'text-blue-400 bg-blue-500/10',
    PATCH:  'text-amber-400 bg-amber-500/10',
    DELETE: 'text-rose-400 bg-rose-500/10',
    PUT:    'text-purple-400 bg-purple-500/10',
  };
  return (
    <div className="flex items-start gap-3 px-4 py-2.5 hover:bg-gray-800/30 border-b border-gray-800/60 transition-colors">
      <span className={`text-[10px] font-bold font-mono px-1.5 py-0.5 rounded w-14 text-center flex-shrink-0 ${mc[method] ?? 'text-gray-400 bg-gray-800'}`}>{method}</span>
      <span className="font-mono text-xs text-gray-300 flex-shrink-0 w-64">{path}</span>
      <span className="text-xs text-gray-500 flex-1">{desc}</span>
      {!auth && <span className="text-[10px] text-gray-600 px-1.5 py-0.5 rounded bg-gray-800 flex-shrink-0">public</span>}
    </div>
  );
}

// ── Main Docs Page ────────────────────────────────────────────────────────────

export default function DropboxDocs() {
  return (
    <div className="max-w-5xl mx-auto space-y-10 pb-12">

      {/* Hero */}
      <div className="bg-gradient-to-br from-blue-600/10 to-purple-600/10 border border-gray-800 rounded-2xl p-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center flex-shrink-0">
            <HardDrive size={22} className="text-blue-400" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-100 mb-1">Dropbox Service</h1>
            <p className="text-sm text-gray-400 leading-relaxed">
              Cloud file storage system with AWS S3 integration, resumable multipart uploads, hierarchical folder structure, and real-time analytics. Built on Node.js + TypeScript running on port <span className="font-mono text-blue-400">3002</span>.
            </p>
            <div className="flex flex-wrap gap-2 mt-3">
              {['Node.js', 'TypeScript', 'Express', 'MongoDB', 'AWS S3', 'SQS', 'JWT Auth'].map(t => (
                <span key={t} className="text-[10px] px-2 py-0.5 rounded-full bg-gray-800 text-gray-400 border border-gray-700">{t}</span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Architecture */}
      <Section icon={Layers} title="System Architecture" color="blue">
        <Card>
          {/* Top level */}
          <div className="flex items-center justify-center gap-2 flex-wrap mb-6">
            <FlowBox label="Frontend" sub="React / Port 5173" color="gray" />
            <Arr />
            <FlowBox label="Dropbox Service" sub="Express / Port 3002" color="blue" />
            <Arr />
            <div className="flex flex-col gap-2">
              <FlowBox label="MongoDB" sub="dropbox_db" color="emerald" />
              <FlowBox label="AWS S3" sub="File Storage" color="amber" />
              <FlowBox label="AWS SQS" sub="Event Queue" color="purple" />
            </div>
          </div>

          <div className="border-t border-gray-800 pt-4 mt-2">
            <p className="text-xs text-gray-500 font-semibold uppercase tracking-wider mb-3">Data Flows</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-gray-400">
              <div className="space-y-1">
                <p className="text-gray-300 font-medium mb-1">Upload Flow</p>
                <p>1. Client requests presigned URL(s) from API</p>
                <p>2. Client uploads directly to S3</p>
                <p>3. Client notifies API of completion</p>
                <p>4. S3 event → SQS → worker confirms in DB</p>
              </div>
              <div className="space-y-1">
                <p className="text-gray-300 font-medium mb-1">Download Flow</p>
                <p>1. Client requests download URL from API</p>
                <p>2. API generates presigned GET URL (1hr TTL)</p>
                <p>3. Client fetches file directly from S3</p>
                <p>4. File served without hitting API server</p>
              </div>
            </div>
          </div>
        </Card>
      </Section>

      {/* Upload Flow */}
      <Section icon={Zap} title="Upload Flow" color="amber">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Single Upload */}
          <Card>
            <p className="text-xs font-semibold text-emerald-400 uppercase tracking-wider mb-4">Single Upload — &lt; 5 MB</p>
            <div className="flex flex-col items-center gap-1">
              <FlowBox label="POST /uploads/initiate" sub="type: single" color="blue" />
              <Arr dir="down" />
              <FlowBox label="API returns presigned PUT URL" sub="1 hour TTL" color="gray" />
              <Arr dir="down" />
              <FlowBox label="Client uploads file to S3" sub="PUT presigned URL" color="amber" />
              <Arr dir="down" />
              <FlowBox label="POST /uploads/:id/complete-single" sub="sends ETag" color="blue" />
              <Arr dir="down" />
              <FlowBox label="File status → COMPLETED" sub="DB updated" color="emerald" />
            </div>
          </Card>

          {/* Multipart Upload */}
          <Card>
            <p className="text-xs font-semibold text-blue-400 uppercase tracking-wider mb-4">Multipart Upload — ≥ 5 MB</p>
            <div className="flex flex-col items-center gap-1">
              <FlowBox label="POST /uploads/initiate" sub="type: multipart, 10MB chunks" color="blue" />
              <Arr dir="down" />
              <FlowBox label="API returns N presigned PUT URLs" sub="one per chunk" color="gray" />
              <Arr dir="down" />
              <FlowBox label="Client uploads chunks in parallel" sub="sends ETag per part" color="amber" />
              <Arr dir="down" />
              <FlowBox label="POST /uploads/:id/complete-multipart" sub="sends all ETags + part numbers" color="blue" />
              <Arr dir="down" />
              <FlowBox label="S3 assembles file" sub="SQS event confirms" color="purple" />
              <Arr dir="down" />
              <FlowBox label="File status → COMPLETED" sub="Worker updates DB" color="emerald" />
            </div>
            <div className="mt-4 p-3 rounded-lg bg-blue-500/5 border border-blue-500/20 text-xs text-gray-400">
              <p className="text-blue-400 font-medium mb-1">Pause / Resume</p>
              <p>Multipart sessions are saved in DB. Resume sends fresh presigned URLs for incomplete parts and continues from where it left off.</p>
            </div>
          </Card>
        </div>
      </Section>

      {/* Schema */}
      <Section icon={Database} title="Database Schema" color="purple">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <SchemaModel name="File" color="blue" fields={[
            { name: '_id', type: 'ObjectId', desc: 'Primary key' },
            { name: 'userId', type: 'string', desc: 'Owner Google ID' },
            { name: 'folderId', type: 'ObjectId', desc: 'Parent folder (null = root)', optional: true },
            { name: 'name', type: 'string', desc: 'Display filename' },
            { name: 'size', type: 'number', desc: 'Size in bytes' },
            { name: 'mimeType', type: 'string', desc: 'MIME type (image/png, etc.)' },
            { name: 'storageKey', type: 'string', desc: 'S3 object key: userId/uuid.ext' },
            { name: 'status', type: 'enum', desc: 'PENDING | UPLOADING | PAUSED | PROCESSING | COMPLETED | FAILED | CANCELLED' },
            { name: 'createdAt', type: 'Date', desc: 'Upload initiation time' },
            { name: 'updatedAt', type: 'Date', desc: 'Last status change time' },
          ]} />

          <SchemaModel name="UploadSession" color="purple" fields={[
            { name: '_id', type: 'ObjectId', desc: 'Session primary key' },
            { name: 'fileId', type: 'ObjectId', desc: 'Associated File document' },
            { name: 's3UploadId', type: 'string', desc: 'AWS S3 multipart upload ID' },
            { name: 'storageKey', type: 'string', desc: 'Target S3 object key' },
            { name: 'totalChunks', type: 'number', desc: 'Total number of parts' },
            { name: 'chunkSize', type: 'number', desc: 'Bytes per chunk (10MB)' },
            { name: 'completedParts', type: 'array', desc: '{ PartNumber, ETag } for each uploaded part' },
            { name: 'status', type: 'enum', desc: 'UPLOADING | PAUSED | COMPLETED | ABORTED' },
          ]} />

          <SchemaModel name="Folder" color="emerald" fields={[
            { name: '_id', type: 'ObjectId', desc: 'Primary key' },
            { name: 'userId', type: 'string', desc: 'Owner Google ID' },
            { name: 'name', type: 'string', desc: 'Display folder name' },
            { name: 'parentId', type: 'ObjectId', desc: 'Parent folder (null = root)', optional: true },
            { name: 'createdAt', type: 'Date', desc: 'Creation timestamp' },
          ]} />

          <SchemaModel name="User" color="amber" fields={[
            { name: '_id', type: 'ObjectId', desc: 'Primary key' },
            { name: 'googleId', type: 'string', desc: 'Google account identifier' },
            { name: 'email', type: 'string', desc: 'Google account email' },
            { name: 'name', type: 'string', desc: 'Display name from Google' },
            { name: 'picture', type: 'string', desc: 'Profile picture URL', optional: true },
            { name: 'createdAt', type: 'Date', desc: 'First login timestamp' },
          ]} />
        </div>

        <Card className="mt-4">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Entity Relationships</p>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <FlowBox label="User (1)" color="amber" />
            <Arr />
            <FlowBox label="Files (∞)" color="blue" />
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs mt-3">
            <FlowBox label="User (1)" color="amber" />
            <Arr />
            <FlowBox label="Folders (∞)" color="emerald" />
            <Arr />
            <FlowBox label="Sub-Folders (∞)" color="emerald" />
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs mt-3">
            <FlowBox label="File (1)" color="blue" />
            <Arr />
            <FlowBox label="UploadSession (1)" color="purple" />
            <span className="text-gray-600">— deleted after completion</span>
          </div>
        </Card>
      </Section>

      {/* Auth Flow */}
      <Section icon={Globe} title="Authentication Flow" color="emerald">
        <Card>
          <div className="flex flex-col md:flex-row items-start md:items-center gap-2 flex-wrap">
            <FlowBox label="Google OAuth" sub="ID Token" color="blue" />
            <Arr />
            <FlowBox label="POST /auth/google" sub="Dropbox Service" color="gray" />
            <Arr />
            <FlowBox label="Verify Google Token" sub="google-auth-library" color="purple" />
            <Arr />
            <FlowBox label="Upsert User" sub="MongoDB" color="emerald" />
            <Arr />
            <FlowBox label="Issue JWT" sub="7-day expiry" color="amber" />
          </div>
          <div className="mt-4 p-3 rounded-lg bg-gray-800/60 text-xs text-gray-400">
            <p className="text-gray-300 font-medium mb-1">JWT Payload</p>
            <code className="font-mono text-emerald-400">{'{ userId, email, name, picture }'}</code>
            <p className="mt-2">Same JWT is also accepted by <span className="text-blue-400">Auth Service (3003)</span> using a shared <code className="font-mono text-amber-400">jwtSecret</code>.</p>
          </div>
        </Card>
      </Section>

      {/* API Reference */}
      <Section icon={Server} title="API Reference" color="rose">
        <Card className="p-0 overflow-hidden">
          <div className="px-4 py-2.5 bg-gray-800/60 border-b border-gray-800">
            <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">Base URL: <span className="text-gray-400 font-mono normal-case">http://localhost:3002/api/v1</span></p>
          </div>

          <div className="px-4 py-2 bg-gray-900/60 border-b border-gray-800">
            <p className="text-[10px] font-bold text-gray-600 uppercase tracking-wider">Auth</p>
          </div>
          <ApiRow method="POST" path="/auth/google" desc="Exchange Google ID token for JWT" auth={false} />
          <ApiRow method="GET" path="/auth/me" desc="Get current user info" />

          <div className="px-4 py-2 bg-gray-900/60 border-b border-gray-800">
            <p className="text-[10px] font-bold text-gray-600 uppercase tracking-wider">Files</p>
          </div>
          <ApiRow method="GET" path="/files" desc="List user's files (filter by folderId)" />
          <ApiRow method="GET" path="/files/:id" desc="Get file metadata" />
          <ApiRow method="GET" path="/files/:id/download-url" desc="Get presigned S3 download URL (1hr TTL)" />
          <ApiRow method="PATCH" path="/files/:id" desc="Rename or move file to another folder" />
          <ApiRow method="DELETE" path="/files/:id" desc="Delete file and remove from S3" />

          <div className="px-4 py-2 bg-gray-900/60 border-b border-gray-800">
            <p className="text-[10px] font-bold text-gray-600 uppercase tracking-wider">Uploads</p>
          </div>
          <ApiRow method="POST" path="/uploads/initiate" desc="Start upload — returns presigned URL(s)" />
          <ApiRow method="POST" path="/uploads/:id/complete-single" desc="Mark single upload as done" />
          <ApiRow method="POST" path="/uploads/:id/complete-multipart" desc="Assemble multipart — sends all ETags" />
          <ApiRow method="POST" path="/uploads/:id/pause" desc="Pause multipart, save progress" />
          <ApiRow method="POST" path="/uploads/:id/resume" desc="Resume — get fresh presigned URLs for remaining parts" />
          <ApiRow method="POST" path="/uploads/:id/abort" desc="Cancel and delete upload session" />
          <ApiRow method="GET" path="/uploads/:id/status" desc="Check upload progress and completed parts" />

          <div className="px-4 py-2 bg-gray-900/60 border-b border-gray-800">
            <p className="text-[10px] font-bold text-gray-600 uppercase tracking-wider">Folders</p>
          </div>
          <ApiRow method="GET" path="/folders" desc="List root folders for current user" />
          <ApiRow method="POST" path="/folders" desc="Create a new folder" />
          <ApiRow method="GET" path="/folders/:id/contents" desc="Get folder's files and sub-folders" />
          <ApiRow method="PATCH" path="/folders/:id" desc="Rename or move folder" />
          <ApiRow method="DELETE" path="/folders/:id" desc="Delete folder (cascade)" />

          <div className="px-4 py-2 bg-gray-900/60 border-b border-gray-800">
            <p className="text-[10px] font-bold text-gray-600 uppercase tracking-wider">Analytics</p>
          </div>
          <ApiRow method="GET" path="/analytics" desc="Summary stats, file types, 14-day trend, bucket breakdown" />
        </Card>
      </Section>

      {/* File Status State Machine */}
      <Section icon={FileText} title="File Status State Machine" color="purple">
        <Card>
          <div className="grid grid-cols-3 md:grid-cols-6 gap-2 text-[10px] text-center mb-4">
            {[
              { s: 'PENDING', c: 'bg-gray-700 text-gray-300' },
              { s: 'UPLOADING', c: 'bg-blue-600/20 text-blue-300 border border-blue-500/30' },
              { s: 'PAUSED', c: 'bg-amber-600/20 text-amber-300 border border-amber-500/30' },
              { s: 'PROCESSING', c: 'bg-purple-600/20 text-purple-300 border border-purple-500/30' },
              { s: 'COMPLETED', c: 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30' },
              { s: 'FAILED', c: 'bg-rose-600/20 text-rose-300 border border-rose-500/30' },
            ].map(({ s, c }) => (
              <div key={s} className={`rounded-lg px-2 py-2 font-semibold ${c}`}>{s}</div>
            ))}
          </div>
          <div className="text-xs text-gray-500 space-y-1.5">
            <div className="flex gap-2"><span className="text-gray-400 font-mono w-24">PENDING</span><span>→</span><span>Initial state when upload is initiated</span></div>
            <div className="flex gap-2"><span className="text-gray-400 font-mono w-24">UPLOADING</span><span>→</span><span>Client is actively uploading chunks to S3</span></div>
            <div className="flex gap-2"><span className="text-gray-400 font-mono w-24">PAUSED</span><span>→</span><span>Client paused; progress saved in UploadSession</span></div>
            <div className="flex gap-2"><span className="text-gray-400 font-mono w-24">PROCESSING</span><span>→</span><span>S3 is assembling multipart; awaiting SQS event</span></div>
            <div className="flex gap-2"><span className="text-gray-400 font-mono w-24">COMPLETED</span><span>→</span><span>File confirmed in S3, available for download</span></div>
            <div className="flex gap-2"><span className="text-gray-400 font-mono w-24">FAILED</span><span>→</span><span>Upload error — session cleaned up</span></div>
            <div className="flex gap-2"><span className="text-gray-400 font-mono w-24">CANCELLED</span><span>→</span><span>User aborted — S3 multipart aborted too</span></div>
          </div>
        </Card>
      </Section>
    </div>
  );
}
