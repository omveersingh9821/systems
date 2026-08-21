import { useState, useEffect, useCallback, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import Pagination from '../../components/Pagination';
import {
  Shield, Users, Lock, BookOpen, X, Check,
  Trash2, Edit2, Plus, Loader2, Crown, AlertTriangle,
} from 'lucide-react';
import { usePermissions } from '../../contexts/PermissionContext';
import { useAuth } from '../../context/AuthContext';
import Docs from './components/Docs';
import {
  usersApi, rolesApi, groupsApi, policiesApi,
  RBACUser, Role, Group, Policy,
} from '../../services/authApi';
// ── Permission strings available in the policy editor ─────────────────────────
// These string constants mirror the permission keys enforced by the Auth Service
// backend. They exist here solely as a UI convenience — to let admins pick
// permissions when building policies.
//
// The Auth Service backend is the authoritative source for what these strings
// mean and whether a given user holds them. Adding a new service:
//   1. Define the permission strings in the Auth Service (backend).
//   2. Add the same strings here so they appear in the policy editor UI.
//
// This is NOT where user permissions are evaluated — that happens in
// PermissionContext via the Auth Service API.
const ALL_PERMISSIONS: Record<string, string[]> = {
  'Dropbox - Files': [
    'dropbox:files:read',
    'dropbox:files:upload',
    'dropbox:files:delete',
    'dropbox:files:rename',
    'dropbox:files:download',
  ],
  'Dropbox - Uploads': [
    'dropbox:uploads:view',
    'dropbox:uploads:pause',
    'dropbox:uploads:cancel',
  ],
  'Dropbox - Analytics': [
    'dropbox:analytics:view',
  ],
  'RBAC - Users': [
    'rbac:users:view',
    'rbac:users:edit',
    'rbac:users:root',
  ],
  'RBAC - Roles': [
    'rbac:roles:view',
    'rbac:roles:manage',
  ],
  'RBAC - Groups': [
    'rbac:groups:view',
    'rbac:groups:manage',
  ],
  'RBAC - Policies': [
    'rbac:policies:view',
    'rbac:policies:manage',
  ],
  'GenAI - Pipeline': [
    'genai:pipeline:view',
    'genai:pipeline:debug',
    'genai:pipeline:admin',
    'genai:agents:use',
    'genai:agents:debug',
    'genai:agents:admin',
  ],
  'URL Shortener - Links': [
    'urlshortener:links:read',
    'urlshortener:links:create',
    'urlshortener:links:delete',
  ],
  'URL Shortener - Analytics': [
    'urlshortener:analytics:view',
  ],
  'Rate Limiter - Rules': [
    'ratelimiter:rules:view',
    'ratelimiter:rules:create',
    'ratelimiter:rules:update',
    'ratelimiter:rules:delete',
  ],
  'Rate Limiter - Stats': [
    'ratelimiter:stats:view',
    'ratelimiter:stats:reset',
  ],
};

// ── Small reusable components ──────────────────────────────────────────────────

function SystemBadge({ isSystem }: { isSystem: boolean }) {
  if (!isSystem) return null;
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-purple-500/10 text-purple-400 border border-purple-500/20">
      System
    </span>
  );
}

function RootBadge() {
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
      <Crown size={9} />
      Root
    </span>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-gray-900 border border-gray-800 rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800">
          <h3 className="text-sm font-semibold text-gray-200">{title}</h3>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-gray-800 text-gray-500 hover:text-gray-300 transition-colors"
          >
            <X size={16} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

function FormField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-gray-400 uppercase tracking-wider">{label}</label>
      {children}
    </div>
  );
}

function TextInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <input
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-blue-500 transition-colors"
    />
  );
}

function MultiSelect<T extends { id: string; name: string }>({
  items,
  selected,
  onChange,
  placeholder,
}: {
  items: T[];
  selected: string[];
  onChange: (ids: string[]) => void;
  placeholder?: string;
}) {
  const toggle = (id: string) => {
    onChange(selected.includes(id) ? selected.filter(s => s !== id) : [...selected, id]);
  };

  return (
    <div className="border border-gray-700 rounded-lg overflow-hidden max-h-40 overflow-y-auto bg-gray-800/50">
      {items.length === 0 ? (
        <p className="text-xs text-gray-600 px-3 py-2">{placeholder ?? 'No items available'}</p>
      ) : (
        items.map(item => (
          <button
            key={item.id}
            type="button"
            onClick={() => toggle(item.id)}
            className={`w-full flex items-center gap-2 px-3 py-2 text-xs transition-colors hover:bg-gray-700/60 ${
              selected.includes(item.id) ? 'text-blue-400' : 'text-gray-400'
            }`}
          >
            <div
              className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 transition-colors ${
                selected.includes(item.id)
                  ? 'bg-blue-600 border-blue-600'
                  : 'border-gray-600'
              }`}
            >
              {selected.includes(item.id) && <Check size={10} className="text-white" />}
            </div>
            {item.name}
          </button>
        ))
      )}
    </div>
  );
}

function SaveButton({ loading, label = 'Save', onClick }: { loading: boolean; label?: string; onClick?: () => void }) {
  return (
    <button
      type={onClick ? 'button' : 'submit'}
      onClick={onClick}
      disabled={loading}
      className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm rounded-lg transition-colors"
    >
      {loading && <Loader2 size={14} className="animate-spin" />}
      {label}
    </button>
  );
}

// ── USERS TAB ─────────────────────────────────────────────────────────────────

const PAGE_SIZE = 10;

function UsersTab() {
  const { isRootUser: callerIsRoot } = usePermissions();
  const { user: me } = useAuth();
  const [users, setUsers] = useState<RBACUser[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [editUser, setEditUser] = useState<RBACUser | null>(null);
  const [saving, setSaving] = useState(false);
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [rootConfirm, setRootConfirm] = useState<RBACUser | null>(null);
  const [page, setPage] = useState(1);
  const pageUsers = useMemo(() => users.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [users, page]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [u, r, g] = await Promise.all([usersApi.list(), rolesApi.list(), groupsApi.list()]);
      setUsers(u);
      setRoles(r);
      setGroups(g);
    } catch {
      // silently handle
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openEdit = (u: RBACUser) => {
    setEditUser(u);
    setSelectedRoles(u.roleIds);
    setSelectedGroups(u.groupIds);
  };

  const saveRolesGroups = async () => {
    if (!editUser) return;
    setSaving(true);
    try {
      await usersApi.updateRoles(editUser.id, selectedRoles);
      await usersApi.updateGroups(editUser.id, selectedGroups);
      await load();
      setEditUser(null);
    } finally {
      setSaving(false);
    }
  };

  const confirmToggleRoot = (u: RBACUser) => setRootConfirm(u);

  const doToggleRoot = async () => {
    if (!rootConfirm) return;
    try {
      await usersApi.setRoot(rootConfirm.id, !rootConfirm.isRootUser);
      await load();
    } catch {
      // silently handle
    } finally {
      setRootConfirm(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 size={24} className="text-gray-600 animate-spin" />
      </div>
    );
  }

  return (
    <>
      {/* Root toggle confirm modal */}
      {rootConfirm && (
        <Modal
          title={rootConfirm.isRootUser ? 'Remove root access' : 'Grant root access'}
          onClose={() => setRootConfirm(null)}
        >
          <div className="space-y-4">
            <div className="flex items-start gap-3 p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
              <Crown size={16} className="text-amber-400 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-amber-300">
                {rootConfirm.isRootUser
                  ? `This will remove all root privileges from ${rootConfirm.name}. They will only have permissions from their assigned roles and groups.`
                  : `This will grant ${rootConfirm.name} full root access — they will bypass all permission checks and can manage every part of the system.`}
              </p>
            </div>
            <div className="flex items-center gap-2.5 p-3 rounded-lg bg-gray-800/60">
              {rootConfirm.picture ? (
                <img src={rootConfirm.picture} alt={rootConfirm.name} className="w-8 h-8 rounded-full" referrerPolicy="no-referrer" />
              ) : (
                <div className="w-8 h-8 rounded-full bg-blue-600/30 flex items-center justify-center">
                  <span className="text-xs text-blue-400 font-medium">{rootConfirm.name[0]}</span>
                </div>
              )}
              <div>
                <p className="text-sm font-medium text-gray-200">{rootConfirm.name}</p>
                <p className="text-xs text-gray-500">{rootConfirm.email}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                onClick={() => setRootConfirm(null)}
                className="px-4 py-2 text-sm text-gray-400 hover:text-gray-200 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={doToggleRoot}
                className={`flex items-center gap-2 px-4 py-2 text-sm rounded-lg transition-colors text-white ${
                  rootConfirm.isRootUser
                    ? 'bg-red-600 hover:bg-red-500'
                    : 'bg-amber-600 hover:bg-amber-500'
                }`}
              >
                <Crown size={13} />
                {rootConfirm.isRootUser ? 'Remove root access' : 'Grant root access'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      <div className="rounded-xl border border-gray-800 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-800 bg-gray-900/60">
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">User</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Roles</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Groups</th>
              <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800/60">
            {pageUsers.map(u => (
              <tr key={u.id} className="hover:bg-gray-800/30 transition-colors">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    {u.picture ? (
                      <img src={u.picture} alt={u.name} className="w-7 h-7 rounded-full flex-shrink-0" referrerPolicy="no-referrer" />
                    ) : (
                      <div className="w-7 h-7 rounded-full bg-blue-600/30 flex items-center justify-center flex-shrink-0">
                        <span className="text-xs text-blue-400 font-medium">{u.name[0]}</span>
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-gray-200 truncate">{u.name}</p>
                      <p className="text-xs text-gray-500 truncate">{u.email}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  {u.isRootUser ? <RootBadge /> : <span className="text-xs text-gray-600">—</span>}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1">
                    {(u.roles ?? []).map((r: any) => (
                      <span key={r.id ?? r._id} className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 text-[10px] border border-blue-500/20">
                        {r.name}
                      </span>
                    ))}
                    {(!u.roles || u.roles.length === 0) && <span className="text-xs text-gray-600">None</span>}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1">
                    {(u.groups ?? []).map((g: any) => (
                      <span key={g.id ?? g._id} className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 text-[10px] border border-emerald-500/20">
                        {g.name}
                      </span>
                    ))}
                    {(!u.groups || u.groups.length === 0) && <span className="text-xs text-gray-600">None</span>}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    {callerIsRoot && (
                      <button
                        onClick={() => confirmToggleRoot(u)}
                        disabled={u.userId === me?.id}
                        title={
                          u.userId === me?.id
                            ? 'Cannot modify your own root status'
                            : u.isRootUser ? 'Remove root access' : 'Grant root access'
                        }
                        className={`p-1.5 rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${
                          u.isRootUser
                            ? 'text-amber-400 hover:bg-amber-400/10'
                            : 'text-gray-500 hover:text-amber-400 hover:bg-amber-400/10'
                        }`}
                      >
                        <Crown size={13} />
                      </button>
                    )}
                    <button
                      onClick={() => openEdit(u)}
                      title="Edit roles & groups"
                      className="p-1.5 rounded-lg text-gray-500 hover:text-blue-400 hover:bg-blue-400/10 transition-colors"
                    >
                      <Edit2 size={13} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {users.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center py-10 text-gray-600 text-xs">No users found</td>
              </tr>
            )}
          </tbody>
        </table>
        <Pagination total={users.length} page={page} pageSize={PAGE_SIZE} onChange={setPage} />
      </div>

      {editUser && (
        <Modal title={`Edit: ${editUser.name}`} onClose={() => setEditUser(null)}>
          <div className="space-y-4">
            <FormField label="Roles">
              <MultiSelect
                items={roles.map(r => ({ id: r.id, name: r.name }))}
                selected={selectedRoles}
                onChange={setSelectedRoles}
              />
            </FormField>
            <FormField label="Groups">
              <MultiSelect
                items={groups.map(g => ({ id: g.id, name: g.name }))}
                selected={selectedGroups}
                onChange={setSelectedGroups}
              />
            </FormField>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setEditUser(null)}
                className="px-4 py-2 text-sm text-gray-400 hover:text-gray-200 transition-colors"
              >
                Cancel
              </button>
              <SaveButton loading={saving} onClick={saveRolesGroups} />
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

// ── ROLES TAB ─────────────────────────────────────────────────────────────────

interface RoleFormState {
  name: string;
  description: string;
  policyIds: string[];
}

function RolesTab() {
  const [roles, setRoles] = useState<Role[]>([]);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [loading, setLoading] = useState(true);
  const [editRole, setEditRole] = useState<Role | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<RoleFormState>({ name: '', description: '', policyIds: [] });
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const pageRoles = useMemo(() => roles.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [roles, page]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [r, p] = await Promise.all([rolesApi.list(), policiesApi.list()]);
      setRoles(r);
      setPolicies(p);
    } catch {
      // silently handle
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openCreate = () => {
    setForm({ name: '', description: '', policyIds: [] });
    setShowCreate(true);
    setEditRole(null);
  };

  const openEdit = (r: Role) => {
    setForm({ name: r.name, description: r.description, policyIds: r.policyIds });
    setEditRole(r);
    setShowCreate(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editRole) {
        await rolesApi.update(editRole.id, form);
      } else {
        await rolesApi.create(form);
      }
      await load();
      setEditRole(null);
      setShowCreate(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeleting(id);
    try {
      await rolesApi.delete(id);
      await load();
    } finally {
      setDeleting(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 size={24} className="text-gray-600 animate-spin" />
      </div>
    );
  }

  return (
    <>
      <div className="flex justify-end mb-4">
        <button
          onClick={openCreate}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded-lg transition-colors"
        >
          <Plus size={14} />
          New Role
        </button>
      </div>

      <div className="rounded-xl border border-gray-800 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-800 bg-gray-900/60">
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Name</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Description</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Policies</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Type</th>
              <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800/60">
            {pageRoles.map(r => (
              <tr key={r.id} className="hover:bg-gray-800/30 transition-colors">
                <td className="px-4 py-3 text-xs font-medium text-gray-200">{r.name}</td>
                <td className="px-4 py-3 text-xs text-gray-500 max-w-[200px] truncate">{r.description || '—'}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1">
                    {(r.policies ?? []).map((p: any) => (
                      <span key={p.id ?? p._id} className="px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-400 text-[10px] border border-purple-500/20">
                        {p.name}
                      </span>
                    ))}
                    {(!r.policies || r.policies.length === 0) && <span className="text-xs text-gray-600">None</span>}
                  </div>
                </td>
                <td className="px-4 py-3"><SystemBadge isSystem={r.isSystem} /></td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      onClick={() => openEdit(r)}
                      className="p-1.5 rounded-lg text-gray-500 hover:text-blue-400 hover:bg-blue-400/10 transition-colors"
                    >
                      <Edit2 size={13} />
                    </button>
                    {!r.isSystem && (
                      <button
                        onClick={() => handleDelete(r.id)}
                        disabled={deleting === r.id}
                        className="p-1.5 rounded-lg text-gray-500 hover:text-red-400 hover:bg-red-400/10 transition-colors disabled:opacity-40"
                      >
                        {deleting === r.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {roles.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center py-10 text-gray-600 text-xs">No roles found</td>
              </tr>
            )}
          </tbody>
        </table>
        <Pagination total={roles.length} page={page} pageSize={PAGE_SIZE} onChange={setPage} />
      </div>

      {(showCreate || editRole) && (
        <Modal
          title={editRole ? `Edit Role: ${editRole.name}` : 'Create Role'}
          onClose={() => { setEditRole(null); setShowCreate(false); }}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <FormField label="Name">
              <TextInput value={form.name} onChange={v => setForm(f => ({ ...f, name: v }))} placeholder="Role name" />
            </FormField>
            <FormField label="Description">
              <TextInput value={form.description} onChange={v => setForm(f => ({ ...f, description: v }))} placeholder="Description" />
            </FormField>
            <FormField label="Policies">
              <MultiSelect
                items={policies.map(p => ({ id: p.id, name: p.name }))}
                selected={form.policyIds}
                onChange={ids => setForm(f => ({ ...f, policyIds: ids }))}
              />
            </FormField>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => { setEditRole(null); setShowCreate(false); }}
                className="px-4 py-2 text-sm text-gray-400 hover:text-gray-200 transition-colors"
              >
                Cancel
              </button>
              <SaveButton loading={saving} label={editRole ? 'Save Changes' : 'Create Role'} />
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

// ── GROUPS TAB ────────────────────────────────────────────────────────────────

interface GroupFormState {
  name: string;
  description: string;
  policyIds: string[];
  memberIds: string[];
}

function GroupsTab() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [users, setUsers] = useState<RBACUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [editGroup, setEditGroup] = useState<Group | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<GroupFormState>({ name: '', description: '', policyIds: [], memberIds: [] });
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const pageGroups = useMemo(() => groups.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [groups, page]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [g, p, u] = await Promise.all([groupsApi.list(), policiesApi.list(), usersApi.list()]);
      setGroups(g);
      setPolicies(p);
      setUsers(u);
    } catch {
      // silently handle
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openCreate = () => {
    setForm({ name: '', description: '', policyIds: [], memberIds: [] });
    setShowCreate(true);
    setEditGroup(null);
  };

  const openEdit = (g: Group) => {
    setForm({ name: g.name, description: g.description, policyIds: g.policyIds, memberIds: g.memberIds });
    setEditGroup(g);
    setShowCreate(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editGroup) {
        await groupsApi.update(editGroup.id, form);
      } else {
        await groupsApi.create(form);
      }
      await load();
      setEditGroup(null);
      setShowCreate(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeleting(id);
    try {
      await groupsApi.delete(id);
      await load();
    } finally {
      setDeleting(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 size={24} className="text-gray-600 animate-spin" />
      </div>
    );
  }

  return (
    <>
      <div className="flex justify-end mb-4">
        <button
          onClick={openCreate}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded-lg transition-colors"
        >
          <Plus size={14} />
          New Group
        </button>
      </div>

      <div className="rounded-xl border border-gray-800 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-800 bg-gray-900/60">
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Name</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Description</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Policies</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Members</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Type</th>
              <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800/60">
            {pageGroups.map(g => (
              <tr key={g.id} className="hover:bg-gray-800/30 transition-colors">
                <td className="px-4 py-3 text-xs font-medium text-gray-200">{g.name}</td>
                <td className="px-4 py-3 text-xs text-gray-500 max-w-[160px] truncate">{g.description || '—'}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1">
                    {(g.policies ?? []).map((p: any) => (
                      <span key={p.id ?? p._id} className="px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-400 text-[10px] border border-purple-500/20">
                        {p.name}
                      </span>
                    ))}
                    {(!g.policies || g.policies.length === 0) && <span className="text-xs text-gray-600">None</span>}
                  </div>
                </td>
                <td className="px-4 py-3 text-xs text-gray-400">{g.memberIds.length}</td>
                <td className="px-4 py-3"><SystemBadge isSystem={g.isSystem} /></td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      onClick={() => openEdit(g)}
                      className="p-1.5 rounded-lg text-gray-500 hover:text-blue-400 hover:bg-blue-400/10 transition-colors"
                    >
                      <Edit2 size={13} />
                    </button>
                    {!g.isSystem && (
                      <button
                        onClick={() => handleDelete(g.id)}
                        disabled={deleting === g.id}
                        className="p-1.5 rounded-lg text-gray-500 hover:text-red-400 hover:bg-red-400/10 transition-colors disabled:opacity-40"
                      >
                        {deleting === g.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {groups.length === 0 && (
              <tr>
                <td colSpan={6} className="text-center py-10 text-gray-600 text-xs">No groups found</td>
              </tr>
            )}
          </tbody>
        </table>
        <Pagination total={groups.length} page={page} pageSize={PAGE_SIZE} onChange={setPage} />
      </div>

      {(showCreate || editGroup) && (
        <Modal
          title={editGroup ? `Edit Group: ${editGroup.name}` : 'Create Group'}
          onClose={() => { setEditGroup(null); setShowCreate(false); }}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <FormField label="Name">
              <TextInput value={form.name} onChange={v => setForm(f => ({ ...f, name: v }))} placeholder="Group name" />
            </FormField>
            <FormField label="Description">
              <TextInput value={form.description} onChange={v => setForm(f => ({ ...f, description: v }))} placeholder="Description" />
            </FormField>
            <FormField label="Policies">
              <MultiSelect
                items={policies.map(p => ({ id: p.id, name: p.name }))}
                selected={form.policyIds}
                onChange={ids => setForm(f => ({ ...f, policyIds: ids }))}
              />
            </FormField>
            <FormField label="Members">
              <MultiSelect
                items={users.map(u => ({ id: u.userId, name: `${u.name} (${u.email})` }))}
                selected={form.memberIds}
                onChange={ids => setForm(f => ({ ...f, memberIds: ids }))}
              />
            </FormField>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => { setEditGroup(null); setShowCreate(false); }}
                className="px-4 py-2 text-sm text-gray-400 hover:text-gray-200 transition-colors"
              >
                Cancel
              </button>
              <SaveButton loading={saving} label={editGroup ? 'Save Changes' : 'Create Group'} />
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

// ── POLICIES TAB ──────────────────────────────────────────────────────────────

interface PolicyFormState {
  name: string;
  description: string;
  permissions: string[];
  search: string;
}

function PoliciesTab() {
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [loading, setLoading] = useState(true);
  const [editPolicy, setEditPolicy] = useState<Policy | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<PolicyFormState>({ name: '', description: '', permissions: [], search: '' });
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [expandedPolicy, setExpandedPolicy] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const pagePolicies = useMemo(() => policies.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [policies, page]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const p = await policiesApi.list();
      setPolicies(p);
    } catch {
      // silently handle
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openCreate = () => {
    setForm({ name: '', description: '', permissions: [], search: '' });
    setShowCreate(true);
    setEditPolicy(null);
  };

  const openEdit = (p: Policy) => {
    if (p.isSystem) return;
    setForm({ name: p.name, description: p.description, permissions: [...p.permissions], search: '' });
    setEditPolicy(p);
    setShowCreate(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editPolicy) {
        await policiesApi.update(editPolicy.id, {
          name: form.name,
          description: form.description,
          permissions: form.permissions,
        });
      } else {
        await policiesApi.create({
          name: form.name,
          description: form.description,
          permissions: form.permissions,
        });
      }
      await load();
      setEditPolicy(null);
      setShowCreate(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeleting(id);
    try {
      await policiesApi.delete(id);
      await load();
    } finally {
      setDeleting(null);
    }
  };

  const togglePermission = (perm: string) => {
    setForm(f => ({
      ...f,
      permissions: f.permissions.includes(perm)
        ? f.permissions.filter(p => p !== perm)
        : [...f.permissions, perm],
    }));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 size={24} className="text-gray-600 animate-spin" />
      </div>
    );
  }

  return (
    <>
      <div className="flex justify-end mb-4">
        <button
          onClick={openCreate}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded-lg transition-colors"
        >
          <Plus size={14} />
          New Policy
        </button>
      </div>

      <div className="rounded-xl border border-gray-800 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-800 bg-gray-900/60">
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Name</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Description</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Permissions</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Type</th>
              <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800/60">
            {pagePolicies.map(p => {
              const isExpanded = expandedPolicy === p.id;
              const visiblePerms = isExpanded ? p.permissions : p.permissions.slice(0, 3);
              const extra = p.permissions.length - 3;
              return (
                <tr key={p.id} className="hover:bg-gray-800/30 transition-colors">
                  <td className="px-4 py-3 text-xs font-medium text-gray-200">{p.name}</td>
                  <td className="px-4 py-3 text-xs text-gray-500 max-w-[160px] truncate">{p.description || '—'}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {visiblePerms.map(perm => (
                        <span key={perm} className="px-1.5 py-0.5 rounded bg-gray-700/60 text-gray-400 text-[10px] border border-gray-700 font-mono">
                          {perm}
                        </span>
                      ))}
                      {!isExpanded && extra > 0 && (
                        <button
                          onClick={() => setExpandedPolicy(p.id)}
                          className="px-1.5 py-0.5 rounded bg-gray-700/40 text-gray-500 text-[10px] border border-gray-700 hover:text-gray-300 transition-colors"
                        >
                          +{extra} more
                        </button>
                      )}
                      {isExpanded && (
                        <button
                          onClick={() => setExpandedPolicy(null)}
                          className="px-1.5 py-0.5 rounded bg-gray-700/40 text-gray-500 text-[10px] border border-gray-700 hover:text-gray-300 transition-colors"
                        >
                          Show less
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3"><SystemBadge isSystem={p.isSystem} /></td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      {!p.isSystem && (
                        <>
                          <button
                            onClick={() => openEdit(p)}
                            className="p-1.5 rounded-lg text-gray-500 hover:text-blue-400 hover:bg-blue-400/10 transition-colors"
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            onClick={() => handleDelete(p.id)}
                            disabled={deleting === p.id}
                            className="p-1.5 rounded-lg text-gray-500 hover:text-red-400 hover:bg-red-400/10 transition-colors disabled:opacity-40"
                          >
                            {deleting === p.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {policies.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center py-10 text-gray-600 text-xs">No policies found</td>
              </tr>
            )}
          </tbody>
        </table>
        <Pagination total={policies.length} page={page} pageSize={PAGE_SIZE} onChange={setPage} />
      </div>

      {(showCreate || editPolicy) && (
        <Modal
          title={editPolicy ? `Edit Policy: ${editPolicy.name}` : 'Create Policy'}
          onClose={() => { setEditPolicy(null); setShowCreate(false); }}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <FormField label="Name">
              <TextInput value={form.name} onChange={v => setForm(f => ({ ...f, name: v }))} placeholder="Policy name" />
            </FormField>
            <FormField label="Description">
              <TextInput value={form.description} onChange={v => setForm(f => ({ ...f, description: v }))} placeholder="Description" />
            </FormField>
            <FormField label="Permissions">
              <TextInput
                value={form.search}
                onChange={v => setForm(f => ({ ...f, search: v }))}
                placeholder="Search permissions..."
              />
              <div className="mt-2 border border-gray-700 rounded-lg overflow-hidden max-h-64 overflow-y-auto bg-gray-800/50">
                {Object.entries(ALL_PERMISSIONS).map(([group, perms]) => {
                  const filtered = perms.filter(p =>
                    !form.search || p.toLowerCase().includes(form.search.toLowerCase())
                  );
                  if (filtered.length === 0) return null;
                  return (
                    <div key={group}>
                      <div className="px-3 py-1.5 bg-gray-900/60 border-b border-gray-700">
                        <span className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">{group}</span>
                      </div>
                      {filtered.map(perm => (
                        <button
                          key={perm}
                          type="button"
                          onClick={() => togglePermission(perm)}
                          className={`w-full flex items-center gap-2 px-3 py-2 text-xs transition-colors hover:bg-gray-700/60 ${
                            form.permissions.includes(perm) ? 'text-blue-400' : 'text-gray-400'
                          }`}
                        >
                          <div
                            className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 transition-colors ${
                              form.permissions.includes(perm) ? 'bg-blue-600 border-blue-600' : 'border-gray-600'
                            }`}
                          >
                            {form.permissions.includes(perm) && <Check size={10} className="text-white" />}
                          </div>
                          <span className="font-mono">{perm}</span>
                        </button>
                      ))}
                    </div>
                  );
                })}
              </div>
              <p className="text-[10px] text-gray-600 mt-1">{form.permissions.length} permission(s) selected</p>
            </FormField>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => { setEditPolicy(null); setShowCreate(false); }}
                className="px-4 py-2 text-sm text-gray-400 hover:text-gray-200 transition-colors"
              >
                Cancel
              </button>
              <SaveButton loading={saving} label={editPolicy ? 'Save Changes' : 'Create Policy'} />
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

// ── MAIN PAGE ─────────────────────────────────────────────────────────────────

type TabId = 'users' | 'roles' | 'groups' | 'policies';

const TABS: { id: TabId; label: string; icon: React.ElementType }[] = [
  { id: 'users',    label: 'Users',    icon: Users    },
  { id: 'roles',    label: 'Roles',    icon: Shield   },
  { id: 'groups',   label: 'Groups',   icon: BookOpen },
  { id: 'policies', label: 'Policies', icon: Lock     },
];

export default function RBACPage() {
  const { can, isRootUser, loading } = usePermissions();
  const location = useLocation();
  const [activeTab, setActiveTab] = useState<TabId>('users');

  const sub = location.pathname.split('/')[2];

  if (sub === 'docs') {
    return (
      <div className="flex-1 overflow-y-auto p-6 h-full">
        <Docs />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full py-20">
        <Loader2 size={28} className="text-gray-600 animate-spin" />
      </div>
    );
  }

  const tabPermissions: Record<TabId, string> = {
    users: 'rbac:users:view', roles: 'rbac:roles:view',
    groups: 'rbac:groups:view', policies: 'rbac:policies:view',
  };
  const visibleTabs = TABS.filter(tab => isRootUser || can(tabPermissions[tab.id]));
  const hasAccess = visibleTabs.length > 0;

  if (!hasAccess) {
    return (
      <div className="flex flex-col items-center justify-center h-full py-24 text-center px-6">
        <div className="w-16 h-16 rounded-2xl bg-red-500/10 flex items-center justify-center mb-4">
          <AlertTriangle size={28} className="text-red-400" />
        </div>
        <h2 className="text-lg font-semibold text-gray-200 mb-2">Access Denied</h2>
        <p className="text-gray-500 text-sm max-w-sm">
          You don't have permission to view the RBAC administration panel.
          Contact an authorized access-control manager to grant access.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800 flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-blue-600/20 flex items-center justify-center">
            <Shield size={16} className="text-blue-400" />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-gray-200">Access Control</h1>
            <p className="text-xs text-gray-500">Manage users, roles, groups, and policies</p>
          </div>
        </div>
        {isRootUser && <RootBadge />}
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-800 px-6 flex-shrink-0">
        {visibleTabs.map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-3 text-sm border-b-2 transition-colors -mb-px ${
                isActive
                  ? 'border-blue-500 text-blue-400'
                  : 'border-transparent text-gray-500 hover:text-gray-300'
              }`}
            >
              <Icon size={14} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto p-6">
        {activeTab === 'users'    && <UsersTab />}
        {activeTab === 'roles'    && <RolesTab />}
        {activeTab === 'groups'   && <GroupsTab />}
        {activeTab === 'policies' && <PoliciesTab />}
      </div>
    </div>
  );
}
