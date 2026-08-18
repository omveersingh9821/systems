import type { AppRoute } from './types';

// ─────────────────────────────────────────────────────────────────────────────
// KEY VALIDATION
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Walks the entire route tree and throws if any key is missing or duplicated.
 * Run at app startup in development only.
 */
export function validateRouteKeys(routes: AppRoute[]): void {
  const seen = new Set<string>();

  function walk(items: AppRoute[], parentKey?: string): void {
    for (const route of items) {
      if (!route.key) {
        throw new Error(
          `[routeConfig] Route is missing a "key".\n` +
          `  Parent: ${parentKey ?? 'root'}\n` +
          `  Path:   ${route.path}\n` +
          `  Label:  ${route.label}`
        );
      }
      if (seen.has(route.key)) {
        throw new Error(
          `[routeConfig] Duplicate route key detected: "${route.key}".\n` +
          `  Keys must be globally unique and stable.\n` +
          `  Do NOT generate keys from labels or paths.`
        );
      }
      seen.add(route.key);
      if (route.children) walk(route.children, route.key);
    }
  }

  walk(routes);
}

// ─────────────────────────────────────────────────────────────────────────────
// PERMISSION CONTEXT INTERFACE
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Subset of PermissionContext values needed by route utilities.
 *
 * These values come from the Auth Service — they are never hardcoded here.
 *
 *   Auth Service → permissionsApi.getMyPermissions()
 *        ↓
 *   PermissionContext  { permissions: string[], isRootUser: boolean }
 *        ↓
 *   RoutePermCtx  { can(), isRootUser }
 */
export interface RoutePermCtx {
  /**
   * Returns true if the user holds the given permission key.
   * Implemented by PermissionContext as: isRootUser || permissions.includes(key)
   * Permissions are fetched from the Auth Service — never hardcoded.
   */
  can: (permission: string) => boolean;

  /** True if the Auth Service identified this user as a root/super-admin. */
  isRootUser: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// VISIBILITY HELPERS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns true if a route is accessible to the current user.
 *
 * Checks (in order):
 *  1. requiresRoot  — must be root user (from Auth Service)
 *  2. permission    — must hold the specified permission key (from Auth Service)
 *
 * If neither is set, the route is visible to all authenticated users.
 * The route config declares WHAT to check; Auth Service decides the outcome.
 */
function isRouteAccessible(route: AppRoute, ctx: RoutePermCtx): boolean {
  if (route.requiresRoot && !ctx.isRootUser) return false;
  if (route.permission && !ctx.can(route.permission)) return false;
  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
// SIDEBAR FILTERING
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns the subset of routes that should appear in the sidebar.
 *
 * A route is included when ALL of the following are true:
 *  1. showInSidebar === true
 *  2. active !== false  (false = coming-soon — always shown, greyed out)
 *  3. isRouteAccessible() returns true (checked against Auth Service permissions)
 *
 * For routes with children:
 *  - Children are filtered recursively by the same rules
 *  - Parent is hidden if ALL children are filtered out
 *    (parent-only rows with no navigable children are useless)
 *
 * React keys: always use route.key — never index, path, or label.
 */
export function getVisibleSidebarRoutes(routes: AppRoute[], ctx: RoutePermCtx): AppRoute[] {
  const result: AppRoute[] = [];

  for (const route of routes) {
    if (!route.showInSidebar) continue;

    // Coming-soon items — always show (greyed out), skip permission check
    if (route.active === false) {
      result.push(route);
      continue;
    }

    if (!isRouteAccessible(route, ctx)) continue;

    if (route.children && route.children.length > 0) {
      const visibleChildren = getVisibleSidebarRoutes(route.children, ctx);
      if (visibleChildren.length === 0) continue; // hide parent with no visible children
      result.push({ ...route, children: visibleChildren });
    } else {
      result.push(route);
    }
  }

  return result;
}

// ─────────────────────────────────────────────────────────────────────────────
// ROUTER CONFIG GENERATION
// ─────────────────────────────────────────────────────────────────────────────

export interface GeneratedRoute {
  /** Use as React key — stable, never an index */
  key: string;
  /**
   * Path registered with React Router.
   * Routes with children get `/*` — the component handles sub-routing internally.
   */
  routerPath: string;
  /** Original route config item — passed to PermissionGuard */
  route: AppRoute;
}

/**
 * Converts routeConfig into a flat list of React Router registrations.
 * Only includes routes that are active and have a component.
 */
export function generateRouterConfig(routes: AppRoute[]): GeneratedRoute[] {
  const result: GeneratedRoute[] = [];

  for (const route of routes) {
    if (route.active === false) continue;
    if (!route.component) continue;

    const hasChildren = route.children && route.children.length > 0;
    const routerPath = hasChildren ? `${route.path}/*` : route.path;

    result.push({ key: route.key, routerPath, route });
  }

  return result;
}

// ─────────────────────────────────────────────────────────────────────────────
// DOCS ROUTE DETECTION
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns all active routes that have a child with path === 'docs'.
 * Used by the DocsHub page to auto-list services that have documentation.
 */
export function getRoutesWithDocs(routes: AppRoute[]): AppRoute[] {
  return routes.filter(
    route =>
      route.active !== false &&
      route.children?.some(c => c.path === 'docs'),
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// UTILITY: FIND BY KEY
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Finds a route anywhere in the tree by its stable key.
 * Useful for breadcrumbs, programmatic navigation, etc.
 */
export function findRouteByKey(routes: AppRoute[], key: string): AppRoute | undefined {
  for (const route of routes) {
    if (route.key === key) return route;
    if (route.children) {
      const found = findRouteByKey(route.children, key);
      if (found) return found;
    }
  }
  return undefined;
}
