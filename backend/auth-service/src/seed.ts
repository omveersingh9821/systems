import { PolicyModel } from './models/Policy';
import { RoleModel } from './models/Role';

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
];

const DROPBOX_ALL = [
  'dropbox:files:read',
  'dropbox:files:upload',
  'dropbox:files:delete',
  'dropbox:files:rename',
  'dropbox:files:download',
  'dropbox:analytics:view',
  'dropbox:uploads:view',
  'dropbox:uploads:pause',
  'dropbox:uploads:cancel',
];

const RBAC_ALL = [
  'rbac:users:view',
  'rbac:users:edit',
  'rbac:users:root',
  'rbac:roles:view',
  'rbac:roles:manage',
  'rbac:groups:view',
  'rbac:groups:manage',
  'rbac:policies:view',
  'rbac:policies:manage',
];

export async function seedDatabase(): Promise<void> {
  const policyCount = await PolicyModel.countDocuments();
  if (policyCount > 0) {
    console.log('[seed] Data already seeded, skipping.');
    return;
  }

  console.log('[seed] Seeding policies and roles...');

  // ── Policies ──────────────────────────────────────────────────────────────
  const [
    dropboxFull,
    dropboxReadOnly,
    analyticsViewer,
    uploadsManager,
    rbacAdmin,
    administratorAccess,
  ] = await PolicyModel.insertMany([
    {
      name: 'DropboxFullAccess',
      description: 'Full access to all Dropbox features',
      permissions: DROPBOX_ALL,
      isSystem: true,
    },
    {
      name: 'DropboxReadOnly',
      description: 'Read-only access to Dropbox files',
      permissions: [
        'dropbox:files:read',
        'dropbox:files:download',
        'dropbox:uploads:view',
        'dropbox:analytics:view',
      ],
      isSystem: true,
    },
    {
      name: 'AnalyticsViewer',
      description: 'View Dropbox analytics',
      permissions: ['dropbox:analytics:view'],
      isSystem: true,
    },
    {
      name: 'UploadsManager',
      description: 'Manage upload jobs (view, pause, cancel)',
      permissions: [
        'dropbox:uploads:view',
        'dropbox:uploads:pause',
        'dropbox:uploads:cancel',
      ],
      isSystem: true,
    },
    {
      name: 'RBACAdmin',
      description: 'Full access to RBAC administration',
      permissions: RBAC_ALL,
      isSystem: true,
    },
    {
      name: 'AdministratorAccess',
      description: 'Full access to all permissions',
      permissions: ALL_PERMISSIONS,
      isSystem: true,
    },
  ]);

  // ── Roles ──────────────────────────────────────────────────────────────────
  await RoleModel.insertMany([
    {
      name: 'User',
      description: 'Default role for all users — full Dropbox access',
      policyIds: [dropboxFull._id],
      isSystem: true,
    },
    {
      name: 'Admin',
      description: 'Administrator with all permissions',
      policyIds: [administratorAccess._id],
      isSystem: true,
    },
  ]);

  // Suppress unused variable warnings — variables are used implicitly via insertMany ordering
  void dropboxReadOnly;
  void analyticsViewer;
  void uploadsManager;
  void rbacAdmin;

  console.log('[seed] Seeding complete.');
}
