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
  'genai:pipeline:view',
  'genai:pipeline:debug',
  'genai:pipeline:admin',
  'genai:agents:use',
  'genai:agents:debug',
  'genai:agents:admin',
];

const GENAI_PIPELINE = ['genai:pipeline:view'];
const GENAI_AGENT = ['genai:agents:use'];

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
    // Additive feature seeding for installations created before Agentic AI.
    const agentPolicy = await PolicyModel.findOneAndUpdate(
      { name: 'GenAIAgentAccess' },
      { $setOnInsert: { description: 'Use the bounded Agentic AI runtime and learning visualization', permissions: GENAI_AGENT, isSystem: true } },
      { upsert: true, new: true },
    );
    const userRole = await RoleModel.findOne({ name: 'User' });
    if (userRole && !userRole.policyIds.some(id => id.equals(agentPolicy._id))) {
      userRole.policyIds.push(agentPolicy._id);
      await userRole.save();
    }
    await PolicyModel.updateOne(
      { name: 'AdministratorAccess' },
      { $addToSet: { permissions: { $each: ['genai:agents:use', 'genai:agents:debug', 'genai:agents:admin'] } } },
    );
    console.log('[seed] Existing data preserved; additive Agentic AI policy ensured.');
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
    genaiAccess,
    genaiAgentAccess,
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
    {
      name: 'GenAIPipelineAccess',
      description: 'View real RAG pipeline executions',
      permissions: GENAI_PIPELINE,
      isSystem: true,
    },
    {
      name: 'GenAIAgentAccess',
      description: 'Use the bounded Agentic AI runtime and learning visualization',
      permissions: GENAI_AGENT,
      isSystem: true,
    },
  ]);

  // ── Roles ──────────────────────────────────────────────────────────────────
  await RoleModel.insertMany([
    {
      name: 'User',
      description: 'Default role for all users — full Dropbox access',
      policyIds: [dropboxFull._id, genaiAccess._id, genaiAgentAccess._id],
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
