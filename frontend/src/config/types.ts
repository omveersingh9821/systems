// ── Icon type — broad enough for Lucide ForwardRefExoticComponent ─────────────
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type IconComponent = React.ComponentType<any>;

// ── Single route configuration item ───────────────────────────────────────────
export type AppRoute = {
  /**
   * Globally unique, stable identifier — the permanent identity of this route.
   * Must not change when path, label, or component changes.
   * Convention: "parent.child" (e.g. "dropbox.files")
   */
  key: string;

  /**
   * URL path.
   * Absolute for top-level routes: "/dashboard"
   * Relative for child routes:     "files"
   */
  path: string;

  /** Display label shown in sidebar and breadcrumbs */
  label: string;

  /** Lucide icon component */
  icon?: IconComponent;

  /**
   * Page component to render at this route.
   * If absent, no React Router entry is generated for this route.
   */
  component?: React.ComponentType;

  /** Whether to show this item in the sidebar. Defaults to false. */
  showInSidebar?: boolean;

  /**
   * Only visible and accessible to root (super-admin) users.
   * Evaluated against `isRootUser` returned by the Auth Service — not a
   * hardcoded value.
   */
  requiresRoot?: boolean;

  /**
   * Permission KEY that the user must hold to see this route.
   *
   * This is a reference only — a string identifier.
   * The actual true/false evaluation is done by the Auth Service at runtime
   * via PermissionContext.can(). The route config never decides the outcome.
   *
   * Example:
   *   permission: 'dropbox:files:read'
   *
   * At runtime: can('dropbox:files:read') → checked against the permissions
   * array returned by the Auth Service for the current user.
   */
  permission?: string;

  /**
   * Whether this system is implemented.
   * false → renders as "coming soon" in sidebar, no router entry created.
   */
  active?: boolean;

  /**
   * Child routes — used for sidebar sub-navigation.
   * Parent route will auto-hide in sidebar if all children are hidden.
   */
  children?: AppRoute[];

  /**
   * Extensible metadata for future needs:
   * badges, feature flags, analytics IDs, breadcrumbs, keyboard shortcuts, etc.
   */
  metadata?: {
    description?: string;
    category?: string;
    healthUrl?: string;
    serviceLabel?: string;
    [key: string]: unknown;
  };
};
