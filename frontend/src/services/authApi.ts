import axios from 'axios';

// ── Types ──────────────────────────────────────────────────────────────────────

export interface Policy {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  isSystem: boolean;
}

export interface Role {
  id: string;
  name: string;
  description: string;
  policyIds: string[];
  isSystem: boolean;
  policies?: Policy[];
}

export interface Group {
  id: string;
  name: string;
  description: string;
  policyIds: string[];
  memberIds: string[];
  isSystem: boolean;
  policies?: Policy[];
}

export interface RBACUser {
  id: string;
  userId: string;
  email: string;
  name: string;
  picture: string;
  isRootUser: boolean;
  roleIds: string[];
  groupIds: string[];
  roles?: Role[];
  groups?: Group[];
}

// ── Axios instance ─────────────────────────────────────────────────────────────

const TOKEN_KEY = 'dropbox_jwt';

const authAxios = axios.create({
  baseURL: 'http://localhost:3003/api/v1',
});

authAxios.interceptors.request.use(config => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers = config.headers ?? {};
    config.headers['Authorization'] = `Bearer ${token}`;
  }
  return config;
});

// ── API methods ────────────────────────────────────────────────────────────────

export const permissionsApi = {
  async getMyPermissions(): Promise<{ permissions: string[]; isRootUser: boolean }> {
    const { data } = await authAxios.get('/permissions/me');
    return data;
  },
};

export const usersApi = {
  async list(): Promise<RBACUser[]> {
    const { data } = await authAxios.get('/users');
    return data;
  },
  async get(id: string): Promise<RBACUser> {
    const { data } = await authAxios.get(`/users/${id}`);
    return data;
  },
  async updateRoles(id: string, roleIds: string[]): Promise<RBACUser> {
    const { data } = await authAxios.put(`/users/${id}/roles`, { roleIds });
    return data;
  },
  async updateGroups(id: string, groupIds: string[]): Promise<RBACUser> {
    const { data } = await authAxios.put(`/users/${id}/groups`, { groupIds });
    return data;
  },
  async setRoot(id: string, isRootUser: boolean): Promise<RBACUser> {
    const { data } = await authAxios.put(`/users/${id}/root`, { isRootUser });
    return data;
  },
};

export const rolesApi = {
  async list(): Promise<Role[]> {
    const { data } = await authAxios.get('/roles');
    return data;
  },
  async create(payload: { name: string; description: string; policyIds: string[] }): Promise<Role> {
    const { data } = await authAxios.post('/roles', payload);
    return data;
  },
  async update(id: string, payload: Partial<Role>): Promise<Role> {
    const { data } = await authAxios.put(`/roles/${id}`, payload);
    return data;
  },
  async delete(id: string): Promise<void> {
    await authAxios.delete(`/roles/${id}`);
  },
};

export const groupsApi = {
  async list(): Promise<Group[]> {
    const { data } = await authAxios.get('/groups');
    return data;
  },
  async create(payload: {
    name: string;
    description: string;
    policyIds: string[];
    memberIds: string[];
  }): Promise<Group> {
    const { data } = await authAxios.post('/groups', payload);
    return data;
  },
  async update(id: string, payload: Partial<Group>): Promise<Group> {
    const { data } = await authAxios.put(`/groups/${id}`, payload);
    return data;
  },
  async delete(id: string): Promise<void> {
    await authAxios.delete(`/groups/${id}`);
  },
  async setMembers(id: string, memberIds: string[]): Promise<Group> {
    const { data } = await authAxios.put(`/groups/${id}/members`, { memberIds });
    return data;
  },
};

export const policiesApi = {
  async list(): Promise<Policy[]> {
    const { data } = await authAxios.get('/policies');
    return data;
  },
  async create(payload: {
    name: string;
    description: string;
    permissions: string[];
  }): Promise<Policy> {
    const { data } = await authAxios.post('/policies', payload);
    return data;
  },
  async update(id: string, payload: Partial<Policy>): Promise<Policy> {
    const { data } = await authAxios.put(`/policies/${id}`, payload);
    return data;
  },
  async delete(id: string): Promise<void> {
    await authAxios.delete(`/policies/${id}`);
  },
};
