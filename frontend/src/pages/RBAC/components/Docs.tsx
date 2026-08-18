import {
  Shield, Users, Lock, BookOpen, ArrowRight, ArrowDown,
  Database, Server, Key, Crown, AlertTriangle, GitMerge,
} from 'lucide-react';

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

function Arrow({ dir = 'right' }: { dir?: 'right' | 'down' }) {
  return dir === 'down'
    ? <ArrowDown size={14} className="text-gray-600 mx-auto" />
    : <ArrowRight size={14} className="text-gray-600 flex-shrink-0" />;
}

function Tag({ text, color = 'blue' }: { text: string; color?: string }) {
  const colors: Record<string, string> = {
    blue:   'bg-blue-500/10 text-blue-400 border-blue-500/20',
    emerald:'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    amber:  'bg-amber-500/10 text-amber-400 border-amber-500/20',
    rose:   'bg-rose-500/10 text-rose-400 border-rose-500/20',
    purple: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
    gray:   'bg-gray-800 text-gray-400 border-gray-700',
  };
  return (
    <span className={`inline-block border rounded px-1.5 py-0.5 text-[10px] font-mono font-semibold ${colors[color]}`}>
      {text}
    </span>
  );
}

function SchemaField({ name, type, desc, required }: { name: string; type: string; desc: string; required?: boolean }) {
  return (
    <tr className="border-b border-gray-800/60">
      <td className="py-2 pr-3 align-top">
        <span className="font-mono text-[11px] text-blue-300">{name}</span>
        {required && <span className="ml-1 text-rose-400 text-[9px]">*</span>}
      </td>
      <td className="py-2 pr-3 align-top">
        <span className="font-mono text-[10px] text-amber-400">{type}</span>
      </td>
      <td className="py-2 align-top text-[11px] text-gray-500">{desc}</td>
    </tr>
  );
}

function Endpoint({
  method, path, desc, auth, permission,
}: {
  method: string; path: string; desc: string; auth?: string; permission?: string;
}) {
  const mc: Record<string, string> = {
    GET:    'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
    POST:   'bg-blue-500/10 text-blue-400 border-blue-500/30',
    PUT:    'bg-amber-500/10 text-amber-400 border-amber-500/30',
    DELETE: 'bg-rose-500/10 text-rose-400 border-rose-500/30',
  };
  return (
    <div className="flex flex-col gap-1.5 py-3 border-b border-gray-800/60 last:border-0">
      <div className="flex items-center gap-2 flex-wrap">
        <span className={`border rounded px-2 py-0.5 text-[10px] font-bold font-mono ${mc[method]}`}>{method}</span>
        <span className="font-mono text-[11px] text-gray-300">{path}</span>
      </div>
      <p className="text-[11px] text-gray-500 pl-0.5">{desc}</p>
      {(auth || permission) && (
        <div className="flex gap-2 flex-wrap pl-0.5">
          {auth && <Tag text={auth} color="purple" />}
          {permission && <Tag text={permission} color="amber" />}
        </div>
      )}
    </div>
  );
}

// ── Sections ──────────────────────────────────────────────────────────────────

function ArchitectureSection() {
  return (
    <Section icon={Server} title="Architecture" color="blue">
      <Card>
        <p className="text-xs text-gray-400 mb-4 leading-relaxed">
          The Auth Service is a standalone Express/MongoDB microservice. All other services
          in the system defer to it for authentication and authorization decisions.
          The frontend never evaluates permissions — it only reads Auth Service output.
        </p>
        <div className="flex items-center gap-2 flex-wrap justify-center">
          <FlowBox label="Client" sub="Browser / App" color="gray" />
          <Arrow />
          <FlowBox label="Auth Service" sub="Express + JWT" color="blue" />
          <Arrow />
          <FlowBox label="MongoDB" sub="Users, Roles, Groups, Policies" color="purple" />
        </div>
        <div className="mt-5 border-t border-gray-800 pt-4">
          <p className="text-[10px] text-gray-500 font-semibold uppercase tracking-wider mb-3">Frontend Integration</p>
          <div className="flex items-center gap-2 flex-wrap justify-center">
            <FlowBox label="GET /permissions/me" sub="after login" color="emerald" />
            <Arrow />
            <FlowBox label="PermissionContext" sub="can(), isRootUser" color="blue" />
            <Arrow />
            <FlowBox label="Sidebar / Guards" sub="render or redirect" color="amber" />
          </div>
        </div>
      </Card>
    </Section>
  );
}

function PermissionResolutionSection() {
  return (
    <Section icon={GitMerge} title="Permission Resolution" color="purple">
      <Card>
        <p className="text-xs text-gray-400 mb-4 leading-relaxed">
          Effective permissions are the <span className="text-purple-400 font-semibold">union</span> of
          all permissions granted through the user's roles and groups.
          Root users bypass this entirely — they receive <code className="font-mono text-amber-400">ALL_PERMISSIONS</code> from the backend.
        </p>

        {/* Main flow */}
        <div className="space-y-2">
          <FlowBox label="User" sub="userId, roleIds[], groupIds[], isRoot" color="blue" />
          <div className="flex gap-6 justify-center">
            <div className="flex flex-col items-center gap-2">
              <Arrow dir="down" />
              <FlowBox label="Roles" sub="via roleIds[]" color="emerald" />
              <Arrow dir="down" />
              <FlowBox label="Policies" sub="via role.policyIds[]" color="amber" />
            </div>
            <div className="flex flex-col items-center gap-2">
              <Arrow dir="down" />
              <FlowBox label="Groups" sub="via groupIds[]" color="purple" />
              <Arrow dir="down" />
              <FlowBox label="Policies" sub="via group.policyIds[]" color="amber" />
            </div>
          </div>
          <Arrow dir="down" />
          <FlowBox label="Union of all policy.permissions[]" sub="deduplicated string array" color="rose" />
        </div>

        <div className="mt-5 border-t border-gray-800 pt-4 space-y-2">
          <p className="text-[10px] text-gray-500 font-semibold uppercase tracking-wider mb-2">Root User Path</p>
          <div className="flex items-center gap-2 flex-wrap justify-center">
            <FlowBox label="isRoot = true" color="amber" />
            <Arrow />
            <FlowBox label="ALL_PERMISSIONS" sub="all known strings from backend" color="rose" />
            <Arrow />
            <FlowBox label="No DB lookup needed" color="gray" />
          </div>
        </div>
      </Card>

      <Card>
        <p className="text-[10px] text-gray-500 font-semibold uppercase tracking-wider mb-3">ensureUser — First-Login Logic</p>
        <div className="space-y-2 text-xs text-gray-400 leading-relaxed">
          {[
            { cond: 'First user ever in DB', action: 'Auto-assigned isRoot = true' },
            { cond: 'Email in adminEmails config', action: 'Auto-assigned isRoot = true' },
            { cond: 'All other new users', action: 'Assigned default "User" role' },
          ].map(({ cond, action }) => (
            <div key={cond} className="flex items-start gap-3 p-2.5 bg-gray-800/50 rounded-lg">
              <Tag text="IF" color="gray" />
              <span className="text-gray-400 flex-1">{cond}</span>
              <Arrow />
              <span className="text-emerald-400 font-medium">{action}</span>
            </div>
          ))}
        </div>
      </Card>
    </Section>
  );
}

function SchemasSection() {
  return (
    <Section icon={Database} title="Database Schemas" color="emerald">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

        {/* User */}
        <Card>
          <p className="text-xs font-semibold text-gray-300 mb-3 flex items-center gap-2">
            <Users size={13} className="text-blue-400" /> User
          </p>
          <table className="w-full">
            <tbody>
              <SchemaField name="_id"         type="ObjectId"    desc="MongoDB auto-generated" />
              <SchemaField name="userId"       type="string"      desc="Unique app-level identifier" required />
              <SchemaField name="name"         type="string"      desc="Display name from OAuth provider" required />
              <SchemaField name="email"        type="string"      desc="Unique email address" required />
              <SchemaField name="picture"      type="string?"     desc="Avatar URL from OAuth" />
              <SchemaField name="isRoot"       type="boolean"     desc="Grants all permissions; default false" />
              <SchemaField name="roleIds"      type="string[]"    desc="Roles directly assigned to this user" />
              <SchemaField name="groupIds"     type="string[]"    desc="Groups this user belongs to" />
            </tbody>
          </table>
        </Card>

        {/* Role */}
        <Card>
          <p className="text-xs font-semibold text-gray-300 mb-3 flex items-center gap-2">
            <Shield size={13} className="text-purple-400" /> Role
          </p>
          <table className="w-full">
            <tbody>
              <SchemaField name="_id"         type="ObjectId"    desc="MongoDB auto-generated" />
              <SchemaField name="roleId"       type="string"      desc="Unique role identifier" required />
              <SchemaField name="name"         type="string"      desc="Human-readable role name" required />
              <SchemaField name="description"  type="string?"     desc="Optional description" />
              <SchemaField name="policyIds"    type="string[]"    desc="Policies attached to this role" />
              <SchemaField name="isSystem"     type="boolean"     desc="System roles cannot be deleted/modified" />
            </tbody>
          </table>
        </Card>

        {/* Policy */}
        <Card>
          <p className="text-xs font-semibold text-gray-300 mb-3 flex items-center gap-2">
            <Lock size={13} className="text-amber-400" /> Policy
          </p>
          <table className="w-full">
            <tbody>
              <SchemaField name="_id"          type="ObjectId"    desc="MongoDB auto-generated" />
              <SchemaField name="policyId"      type="string"      desc="Unique policy identifier" required />
              <SchemaField name="name"          type="string"      desc="Human-readable policy name" required />
              <SchemaField name="description"   type="string?"     desc="Optional description" />
              <SchemaField name="permissions"   type="string[]"    desc="Permission key strings this policy grants" required />
              <SchemaField name="isSystem"      type="boolean"     desc="System policies cannot be deleted/modified" />
            </tbody>
          </table>
        </Card>

        {/* Group */}
        <Card>
          <p className="text-xs font-semibold text-gray-300 mb-3 flex items-center gap-2">
            <BookOpen size={13} className="text-emerald-400" /> Group
          </p>
          <table className="w-full">
            <tbody>
              <SchemaField name="_id"          type="ObjectId"    desc="MongoDB auto-generated" />
              <SchemaField name="groupId"       type="string"      desc="Unique group identifier" required />
              <SchemaField name="name"          type="string"      desc="Human-readable group name" required />
              <SchemaField name="description"   type="string?"     desc="Optional description" />
              <SchemaField name="policyIds"     type="string[]"    desc="Policies attached to this group" />
              <SchemaField name="memberIds"     type="string[]"    desc="userIds of members" />
              <SchemaField name="isSystem"      type="boolean"     desc="System groups cannot be deleted/modified" />
            </tbody>
          </table>
        </Card>

      </div>
    </Section>
  );
}

function ApiSection() {
  return (
    <Section icon={Key} title="API Reference" color="amber">

      {/* Users */}
      <Card>
        <p className="text-[10px] text-gray-500 font-semibold uppercase tracking-wider mb-1">Users — /api/auth/users</p>
        <Endpoint
          method="GET" path="/"
          desc="List all users with role/group names resolved."
          auth="JWT" permission="rbac:users:view | isRoot"
        />
        <Endpoint
          method="GET" path="/:id"
          desc="Get single user by userId."
          auth="JWT" permission="rbac:users:view | isRoot"
        />
        <Endpoint
          method="PUT" path="/:id/roles"
          desc="Replace user's roleIds array."
          auth="JWT" permission="rbac:users:edit | isRoot"
        />
        <Endpoint
          method="PUT" path="/:id/groups"
          desc="Replace user's groupIds array."
          auth="JWT" permission="rbac:users:edit | isRoot"
        />
        <Endpoint
          method="PUT" path="/:id/root"
          desc="Toggle isRoot on a user. Self-demotion blocked (400) unless another root user performs it."
          auth="JWT" permission="isRoot only"
        />
      </Card>

      {/* Roles */}
      <Card>
        <p className="text-[10px] text-gray-500 font-semibold uppercase tracking-wider mb-1">Roles — /api/auth/roles</p>
        <Endpoint
          method="GET" path="/"
          desc="List all roles with resolved policy names."
          auth="JWT" permission="rbac:roles:view | isRoot"
        />
        <Endpoint
          method="POST" path="/"
          desc="Create a new role."
          auth="JWT" permission="rbac:roles:manage | isRoot"
        />
        <Endpoint
          method="PUT" path="/:id"
          desc="Update role name, description, or policyIds. Blocked on isSystem roles."
          auth="JWT" permission="rbac:roles:manage | isRoot"
        />
        <Endpoint
          method="DELETE" path="/:id"
          desc="Delete a role. Blocked on isSystem roles."
          auth="JWT" permission="rbac:roles:manage | isRoot"
        />
      </Card>

      {/* Groups */}
      <Card>
        <p className="text-[10px] text-gray-500 font-semibold uppercase tracking-wider mb-1">Groups — /api/auth/groups</p>
        <Endpoint
          method="GET" path="/"
          desc="List all groups with member count and policy names."
          auth="JWT" permission="rbac:groups:view | isRoot"
        />
        <Endpoint
          method="POST" path="/"
          desc="Create a new group."
          auth="JWT" permission="rbac:groups:manage | isRoot"
        />
        <Endpoint
          method="PUT" path="/:id"
          desc="Update group name, description, or policyIds. Blocked on isSystem groups."
          auth="JWT" permission="rbac:groups:manage | isRoot"
        />
        <Endpoint
          method="DELETE" path="/:id"
          desc="Delete a group. Blocked on isSystem groups."
          auth="JWT" permission="rbac:groups:manage | isRoot"
        />
        <Endpoint
          method="PUT" path="/:id/members"
          desc="Replace the full memberIds array for a group."
          auth="JWT" permission="rbac:groups:manage | isRoot"
        />
      </Card>

      {/* Policies */}
      <Card>
        <p className="text-[10px] text-gray-500 font-semibold uppercase tracking-wider mb-1">Policies — /api/auth/policies</p>
        <Endpoint
          method="GET" path="/"
          desc="List all policies."
          auth="JWT" permission="rbac:policies:view | isRoot"
        />
        <Endpoint
          method="POST" path="/"
          desc="Create a new policy with a permissions string array."
          auth="JWT" permission="rbac:policies:manage | isRoot"
        />
        <Endpoint
          method="PUT" path="/:id"
          desc="Update policy name, description, or permissions. Blocked on isSystem policies."
          auth="JWT" permission="rbac:policies:manage | isRoot"
        />
        <Endpoint
          method="DELETE" path="/:id"
          desc="Delete a policy. Blocked on isSystem policies."
          auth="JWT" permission="rbac:policies:manage | isRoot"
        />
      </Card>

      {/* Permissions */}
      <Card>
        <p className="text-[10px] text-gray-500 font-semibold uppercase tracking-wider mb-1">Permissions — /api/auth/permissions</p>
        <Endpoint
          method="GET" path="/me"
          desc="Return the effective permission strings for the authenticated user. Calls ensureUser on first login. Root users get ALL_PERMISSIONS from the backend."
          auth="JWT"
        />
      </Card>
    </Section>
  );
}

function SecuritySection() {
  return (
    <Section icon={AlertTriangle} title="Security Guardrails" color="rose">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <div className="flex items-center gap-2 mb-3">
            <Crown size={13} className="text-amber-400" />
            <p className="text-xs font-semibold text-gray-300">Self-Demotion Protection</p>
          </div>
          <p className="text-[11px] text-gray-500 leading-relaxed">
            <code className="font-mono text-amber-400">PUT /:id/root</code> returns <code className="font-mono text-rose-400">400</code> when
            the target user is the same as the requester and the new value would remove root access.
            A second root user must perform the demotion.
          </p>
        </Card>

        <Card>
          <div className="flex items-center gap-2 mb-3">
            <Shield size={13} className="text-blue-400" />
            <p className="text-xs font-semibold text-gray-300">System Resources</p>
          </div>
          <p className="text-[11px] text-gray-500 leading-relaxed">
            Roles, groups, and policies with <code className="font-mono text-blue-400">isSystem = true</code> are
            immutable. All PUT and DELETE endpoints check this flag and return <code className="font-mono text-rose-400">403</code> before
            applying any changes.
          </p>
        </Card>

        <Card>
          <div className="flex items-center gap-2 mb-3">
            <Key size={13} className="text-purple-400" />
            <p className="text-xs font-semibold text-gray-300">Frontend Never Decides</p>
          </div>
          <p className="text-[11px] text-gray-500 leading-relaxed">
            The frontend receives permissions from <code className="font-mono text-blue-400">GET /permissions/me</code> and
            passes them through <code className="font-mono text-blue-400">PermissionContext</code>.
            The route config holds only key strings — <code className="font-mono text-purple-400">permission: 'rbac:users:view'</code> is
            a reference, not a value. <code className="font-mono text-blue-400">can(key)</code> delegates to Auth Service output.
          </p>
        </Card>

        <Card>
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle size={13} className="text-rose-400" />
            <p className="text-xs font-semibold text-gray-300">Defense in Depth</p>
          </div>
          <p className="text-[11px] text-gray-500 leading-relaxed">
            The sidebar hides unauthorized links via <code className="font-mono text-blue-400">getVisibleSidebarRoutes()</code>.
            <code className="font-mono text-blue-400">PermissionGuard</code> blocks direct URL access before the component mounts.
            The Auth Service enforces the same permissions on every API call — three independent layers.
          </p>
        </Card>
      </div>
    </Section>
  );
}

// ── Main export ───────────────────────────────────────────────────────────────

export default function Docs() {
  return (
    <div className="max-w-4xl mx-auto space-y-10">

      {/* Header */}
      <div className="bg-gradient-to-br from-blue-600/10 to-purple-600/10 border border-gray-800 rounded-2xl p-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center flex-shrink-0">
            <Shield size={22} className="text-blue-400" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-100 mb-1">Auth Service — RBAC System Design</h1>
            <p className="text-sm text-gray-400 leading-relaxed max-w-2xl">
              Role-Based Access Control implemented as a standalone microservice. Controls authentication,
              user provisioning, role/group/policy management, and permission resolution for all services.
            </p>
            <div className="flex gap-5 mt-4 flex-wrap">
              {[
                { label: '4 Entities', sub: 'User · Role · Group · Policy' },
                { label: '5 Route Groups', sub: 'users · roles · groups · policies · permissions' },
                { label: 'Union Model', sub: 'Roles ∪ Groups → Policies → Permissions' },
              ].map(({ label, sub }) => (
                <div key={label}>
                  <p className="text-sm font-bold text-blue-400">{label}</p>
                  <p className="text-[10px] text-gray-500 mt-0.5">{sub}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <ArchitectureSection />
      <PermissionResolutionSection />
      <SchemasSection />
      <ApiSection />
      <SecuritySection />
    </div>
  );
}
