import { UserModel, IUser } from '../models/User';
import { RoleModel } from '../models/Role';
import { GroupModel } from '../models/Group';
import { PolicyModel } from '../models/Policy';
import config from '../config';

const ALL_PERMISSIONS = [
  'dropbox:files:read',
  'dropbox:files:upload',
  'dropbox:files:delete',
  'dropbox:files:rename',
  'dropbox:files:download',
  'dropbox:analytics:view',
  'dropbox:uploads:view',
  'dropbox:uploads:pause',
  'dropbox:uploads:cancel',
  'rbac:users:view',
  'rbac:users:edit',
  'rbac:users:root',
  'rbac:roles:view',
  'rbac:roles:manage',
  'rbac:groups:view',
  'rbac:groups:manage',
  'rbac:policies:view',
  'rbac:policies:manage',
  'genai:pipeline:view',
  'genai:pipeline:debug',
  'genai:pipeline:admin',
  'genai:agents:use',
  'genai:agents:debug',
  'genai:agents:admin',
];

export async function getEffectivePermissions(
  userId: string
): Promise<{ permissions: string[]; isRootUser: boolean }> {
  const user = await UserModel.findOne({ userId });
  if (!user) return { permissions: [], isRootUser: false };

  if (user.isRootUser) {
    return { permissions: ALL_PERMISSIONS, isRootUser: true };
  }

  const permSet = new Set<string>();

  // Collect from roles
  if (user.roleIds.length > 0) {
    const roles = await RoleModel.find({ _id: { $in: user.roleIds } });
    const rolePolicyIds = roles.flatMap(r => r.policyIds);
    if (rolePolicyIds.length > 0) {
      const rolePolicies = await PolicyModel.find({ _id: { $in: rolePolicyIds } });
      rolePolicies.forEach(p => p.permissions.forEach(perm => permSet.add(perm)));
    }
  }

  // Collect from groups
  if (user.groupIds.length > 0) {
    const groups = await GroupModel.find({ _id: { $in: user.groupIds } });
    const groupPolicyIds = groups.flatMap(g => g.policyIds);
    if (groupPolicyIds.length > 0) {
      const groupPolicies = await PolicyModel.find({ _id: { $in: groupPolicyIds } });
      groupPolicies.forEach(p => p.permissions.forEach(perm => permSet.add(perm)));
    }
  }

  return { permissions: Array.from(permSet), isRootUser: false };
}

export async function hasPermission(
  userId: string,
  permission: string
): Promise<boolean> {
  const { permissions, isRootUser } = await getEffectivePermissions(userId);
  if (isRootUser) return true;
  return permissions.includes(permission);
}

export async function ensureUser(userData: {
  userId: string;
  email: string;
  name: string;
  picture: string;
}): Promise<IUser> {
  const isConfigAdmin = config.adminEmails.includes(userData.email);

  const existing = await UserModel.findOne({ userId: userData.userId });
  if (existing) {
    // Update name/picture in case they changed
    existing.name = userData.name;
    existing.email = userData.email;
    existing.picture = userData.picture;
    // Promote to root if email was added to adminEmails after initial registration
    if (isConfigAdmin && !existing.isRootUser) {
      existing.isRootUser = true;
    }
    await existing.save();
    return existing;
  }

  // New user: root if their email is in adminEmails, or if they are the very first user
  const totalUsers = await UserModel.countDocuments();
  const isFirstUser = totalUsers === 0;

  // Find default 'User' role
  const defaultRole = await RoleModel.findOne({ name: 'User' });
  const roleIds = defaultRole ? [defaultRole._id] : [];

  const newUser = await UserModel.create({
    userId: userData.userId,
    email: userData.email,
    name: userData.name,
    picture: userData.picture,
    isRootUser: isConfigAdmin || isFirstUser,
    roleIds,
    groupIds: [],
  });

  return newUser;
}
