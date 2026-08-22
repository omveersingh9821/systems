/**
 * SINGLE SOURCE OF TRUTH for routing, sidebar navigation, and permission key references.
 *
 * This config drives:
 *   → React Router route registration  (generateRouterConfig)
 *   → Sidebar rendering                (getVisibleSidebarRoutes)
 *   → Route protection                 (PermissionGuard)
 *
 * ── What belongs here ────────────────────────────────────────────────────────
 *   ✓  route key (stable, unique identity)
 *   ✓  path
 *   ✓  label / icon
 *   ✓  component
 *   ✓  showInSidebar
 *   ✓  permission  ← a KEY REFERENCE only (e.g. 'dropbox:files:read')
 *   ✓  requiresRoot  ← flag checked against Auth Service's isRootUser
 *   ✓  children
 *
 * ── What does NOT belong here ─────────────────────────────────────────────────
 *   ✗  permission = true / false
 *   ✗  which permissions the user has
 *   ✗  permission catalogs / definitions
 *
 *   The Auth Service is the source of truth for user permissions.
 *   This config only contains keys that are checked against Auth Service output.
 *
 * ── How to add a new service ──────────────────────────────────────────────────
 *   1. Add an AppRoute entry with a unique key, path, label, icon, component.
 *   2. Set permission to the key string your Auth Service enforces for that route.
 *   3. Add a 'docs' child → service appears in DocsHub automatically.
 *   4. Router, sidebar, and permission guard update automatically.
 */
import {
  LayoutDashboard,
  FolderOpen, Files, Upload, BarChart2, BookOpen,
  Link, ShieldCheck, Bell, Camera, MessageCircle,
  Play, Car, CreditCard, Library,
  Bot, HardDrive, BrainCircuit, Network,
  Orbit,
  Sparkles,
} from 'lucide-react';
import type { AppRoute } from './types';
import { validateRouteKeys } from './routeUtils';
import {platformServices} from './serviceRegistry';

// ── Page components (existing — not rewritten) ─────────────────────────────────
import DashboardPage    from '../pages/Dashboard';
import DropboxPage      from '../pages/Dropbox';
import URLShortenerPage from '../pages/URLShortener';
import RateLimiterPage  from '../pages/RateLimiter';
import RBACPage         from '../pages/RBAC';
import DocsHubPage      from '../pages/DocsHub';
import GenAIPage        from '../pages/GenAI';
import AgenticAILearningPage from '../features/agentic-ai/pages/AgenticAILearningPage';

// ─────────────────────────────────────────────────────────────────────────────
// ROUTE CONFIGURATION
// ─────────────────────────────────────────────────────────────────────────────

export const routeConfig: AppRoute[] = [

  // ── Dashboard ────────────────────────────────────────────────────────────────
  {
    key:           'dashboard',
    path:          '/dashboard',
    label:         'Dashboard',
    icon:          LayoutDashboard,
    component:     DashboardPage,
    showInSidebar: true,
    requiresRoot:  true,            // Auth Service isRootUser flag
    metadata:      { description: 'Admin control center — users, services, health' },
  },

  // ── Docs Hub ─────────────────────────────────────────────────────────────────
  {
    key:           'docs',
    path:          '/docs',
    label:         'Docs',
    icon:          Library,
    component:     DocsHubPage,
    showInSidebar: true,
    // No permission — accessible to all authenticated users
    metadata:      { description: 'System design documentation for all services' },
  },

  // ── Dropbox ──────────────────────────────────────────────────────────────────
  {
    key:           'dropbox',
    path:          '/dropbox',
    label:         'Dropbox',
    icon:          FolderOpen,
    component:     DropboxPage,
    showInSidebar: true,
    // No permission on parent — visible if any child is visible
    // (getVisibleSidebarRoutes hides the parent when all children are filtered out)
    metadata:      { description: 'Cloud file storage with S3 multipart uploads', healthUrl: platformServices.dropbox.url, serviceLabel: platformServices.dropbox.label },
    children: [
      {
        key:           'dropbox.files',
        path:          'files',
        label:         'My Files',
        icon:          Files,
        showInSidebar: true,
        permission:    'dropbox:files:read',      // key ref — evaluated by Auth Service
      },
      {
        key:           'dropbox.uploads',
        path:          'uploads',
        label:         'Uploads',
        icon:          Upload,
        showInSidebar: true,
        permission:    'dropbox:uploads:view',
      },
      {
        key:           'dropbox.analytics',
        path:          'analytics',
        label:         'Analytics',
        icon:          BarChart2,
        showInSidebar: true,
        permission:    'dropbox:analytics:view',
      },
      {
        key:           'dropbox.docs',
        path:          'docs',
        label:         'Docs',
        icon:          BookOpen,
        showInSidebar: true,
        // No permission — docs visible to any user who can see Dropbox
      },
    ],
  },

  // ── URL Shortener ─────────────────────────────────────────────────────────────
  {
    key:           'url-shortener',
    path:          '/url-shortener',
    label:         'URL Shortener',
    icon:          Link,
    component:     URLShortenerPage,
    showInSidebar: true,
    metadata:      { description: 'High-throughput URL shortening with Redis caching' },
    children: [
      {
        key:           'url-shortener.overview',
        path:          'overview',
        label:         'Overview',
        icon:          Link,
        showInSidebar: true,
      },
      {
        key:           'url-shortener.docs',
        path:          'docs',
        label:         'Docs',
        icon:          BookOpen,
        showInSidebar: true,
      },
    ],
  },

  // ── Rate Limiter ──────────────────────────────────────────────────────────────
  {
    key:           'rate-limiter',
    path:          '/rate-limiter',
    label:         'Rate Limiter',
    icon:          ShieldCheck,
    component:     RateLimiterPage,
    showInSidebar: true,
    metadata:      { description: 'Distributed rate limiting with multiple algorithms' },
    children: [
      {
        key:           'rate-limiter.overview',
        path:          'overview',
        label:         'Overview',
        icon:          ShieldCheck,
        showInSidebar: true,
      },
      {
        key:           'rate-limiter.docs',
        path:          'docs',
        label:         'Docs',
        icon:          BookOpen,
        showInSidebar: true,
      },
    ],
  },

  // ── Access Control (RBAC) ─────────────────────────────────────────────────────
  {
    key:           'rbac',
    path:          '/rbac',
    label:         'Access Control',
    icon:          ShieldCheck,
    component:     RBACPage,
    showInSidebar: true,
    permission:    'rbac:users:view',
    metadata:      { description: 'Manage users, roles, groups, and policies' },
    children: [
      {
        key:           'rbac.management',
        path:          'management',
        label:         'Management',
        icon:          ShieldCheck,
        showInSidebar: true,
      },
      {
        key:           'rbac.docs',
        path:          'docs',
        label:         'Docs',
        icon:          BookOpen,
        showInSidebar: true,
      },
    ],
  },

  // ── GenAI Assistant ───────────────────────────────────────────────────────────
  {
    key:           'genai',
    path:          '/genai',
    label:         'AI Assistant',
    icon:          Bot,
    component:     GenAIPage,
    showInSidebar: true,
    metadata:      { description: 'RAG-powered AI chat with document knowledge base', healthUrl: platformServices.genai.url, serviceLabel: platformServices.genai.label },
    children: [
      {
        key:           'genai.chat',
        path:          'chat',
        label:         'Chat',
        icon:          MessageCircle,
        showInSidebar: true,
      },
      {
        key:           'genai.knowledge-base',
        path:          'knowledge-base',
        label:         'Knowledge Base',
        icon:          HardDrive,
        showInSidebar: true,
        // No permission — accessible to all authenticated users
      },
      {
        key:           'genai.knowledge-base.document',
        path:          'knowledge-base/:documentId',
        label:         'Document Details',
        showInSidebar: false,
      },
      {
        key:           'genai.docs',
        path:          'docs',
        label:         'Docs',
        icon:          BookOpen,
        showInSidebar: true,
      },
      {
        key:           'genai.visualizer',
        path:          'visualizer',
        label:         'RAG Visualizer',
        icon:          BrainCircuit,
        showInSidebar: true,
      },
      {
        key:           'genai.agentic-ai',
        path:          'agentic-ai',
        label:         'Agentic AI',
        icon:          Orbit,
        component:     AgenticAILearningPage,
        showInSidebar: true,
        permission:    'genai:agents:use',
      },
      {
        key:           'genai.agentic-ai-studio',
        path:          'agentic-ai-studio',
        label:         'Agentic AI Studio',
        icon:          Sparkles,
        showInSidebar: true,
        permission:    'genai:agents:use',
      },
      {
        key:           'genai.rag-pipeline',
        path:          'rag/pipeline',
        label:         'RAG Pipeline',
        icon:          Network,
        showInSidebar: true,
        permission:    'genai:pipeline:view',
      },
      {
        key:           'genai.workflows.compiler',
        path:         'workflows/compile',
        label:        'Workflow Compiler',
        icon:         Network,
        showInSidebar: true,
        permission:   'genai:agents:use',
      },
    ],
  },

  // ── Coming soon ───────────────────────────────────────────────────────────────
  // active: false → no router entry, greyed out in sidebar.
  // To implement: set active: true, add component, add permission key if needed.
  { key: 'notifications', path: '/notifications', label: 'Notifications', icon: Bell,         showInSidebar: true, active: false },
  { key: 'instagram',     path: '/instagram',     label: 'Instagram',     icon: Camera,       showInSidebar: true, active: false },
  { key: 'whatsapp',      path: '/whatsapp',      label: 'WhatsApp',      icon: MessageCircle,showInSidebar: true, active: false },
  { key: 'youtube',       path: '/youtube',       label: 'YouTube',       icon: Play,         showInSidebar: true, active: false },
  { key: 'uber',          path: '/uber',          label: 'Uber',          icon: Car,          showInSidebar: true, active: false },
  { key: 'payments',      path: '/payments',      label: 'Payments',      icon: CreditCard,   showInSidebar: true, active: false },
];

// ── Development-time key validation ───────────────────────────────────────────
if (import.meta.env.DEV) {
  validateRouteKeys(routeConfig);
}
