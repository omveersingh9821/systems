/**
 * Sidebar — config-driven navigation.
 *
 * Renders navigation items from routeConfig filtered through getVisibleSidebarRoutes().
 * The sidebar never defines routes itself — it is purely a view over the config.
 *
 * Supported item types:
 *   ComingSoonItem  — route.active === false
 *   ExpandableItem  — route.children present (hover-expand with sub-tabs)
 *   LeafItem        — plain nav link (no children)
 */
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LogOut, ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePermissions } from '../../contexts/PermissionContext';
import { routeConfig } from '../../config/routes';
import { getVisibleSidebarRoutes } from '../../config/routeUtils';
import type { AppRoute } from '../../config/types';

// ── Item renderers ─────────────────────────────────────────────────────────────

/** Inactive / coming-soon item — greyed out, no interaction */
function ComingSoonItem({ route }: { route: AppRoute }) {
  const Icon = route.icon;
  return (
    <div className="flex items-center gap-3 px-4 py-2.5 text-gray-600 cursor-not-allowed select-none">
      {Icon && <Icon size={16} />}
      <span className="text-sm">{route.label}</span>
      <span className="ml-auto text-xs text-gray-700">Soon</span>
    </div>
  );
}

/** Plain nav link — no children */
function LeafItem({ route }: { route: AppRoute }) {
  const location = useLocation();
  const navigate = useNavigate();

  // Match: exact or any sub-path (for future nested use)
  const isActive =
    location.pathname === route.path ||
    location.pathname.startsWith(route.path + '/');

  // Dashboard uses amber accent; everything else uses blue
  const isDashboard = route.key === 'dashboard';

  return (
    <button
      onClick={() => navigate(route.path)}
      className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm transition-colors ${
        isActive
          ? isDashboard
            ? 'bg-amber-500/10 text-amber-400 border-r-2 border-amber-500'
            : 'bg-blue-600/20 text-blue-400 border-r-2 border-blue-500'
          : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800'
      }`}
    >
      {route.icon && <route.icon size={16} />}
      <span>{route.label}</span>
    </button>
  );
}

/** Expandable item with sub-tab drawer — hover or active to expand */
function ExpandableItem({ route }: { route: AppRoute }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [hovered, setHovered] = useState(false);

  const onThisRoute = location.pathname.startsWith(route.path);
  const isExpanded = onThisRoute || hovered;

  // Determine which child is active, e.g. /dropbox/uploads → 'uploads'
  const activeSub = onThisRoute
    ? location.pathname.slice(route.path.length).replace(/^\//, '').split('/')[0]
    : '';

  // Children are already filtered by getVisibleSidebarRoutes
  const children = route.children ?? [];

  const handleParentClick = () => {
    if (!onThisRoute) {
      // Navigate to the first visible child, or the parent path as fallback
      const first = children[0];
      navigate(first ? `${route.path}/${first.path}` : route.path);
    }
    // Already on this route → do nothing (drawer toggling is hover-based)
  };

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Parent row */}
      <button
        onClick={handleParentClick}
        className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm transition-colors ${
          onThisRoute
            ? 'bg-blue-600/20 text-blue-400 border-r-2 border-blue-500'
            : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800'
        }`}
      >
        {route.icon && <route.icon size={16} />}
        <span className="flex-1 text-left">{route.label}</span>
        <ChevronRight
          size={13}
          className={`transition-transform duration-200 ${isExpanded ? 'rotate-90' : ''}`}
        />
      </button>

      {/* Sub-tab drawer */}
      <div
        className={`overflow-hidden transition-all duration-200 ${
          isExpanded ? 'max-h-[70vh] opacity-100' : 'max-h-0 opacity-0'
        }`}
      >
        <div className="bg-gray-950/50 py-0.5">
          {children.map(child => {
            const isSubActive = onThisRoute && activeSub === child.path;
            return (
              <button
                key={child.key}
                onClick={() => navigate(`${route.path}/${child.path}`)}
                className={`w-full flex items-center gap-2.5 pl-10 pr-4 py-2 text-sm transition-colors ${
                  isSubActive
                    ? 'text-blue-400 bg-blue-600/10 border-r-2 border-blue-400/60'
                    : 'text-gray-500 hover:text-gray-200 hover:bg-gray-800/60'
                }`}
              >
                {child.icon && <child.icon size={13} />}
                <span>{child.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ── Sidebar ────────────────────────────────────────────────────────────────────

export default function Sidebar() {
  const { user, logout } = useAuth();
  const { can, isRootUser } = usePermissions();

  // Single call produces the filtered, permission-gated tree.
  // can() and isRootUser come from the Auth Service via PermissionContext.
  const visibleRoutes = getVisibleSidebarRoutes(routeConfig, { can, isRootUser });

  return (
    <div className="w-56 h-full bg-gray-900 border-r border-gray-800 flex flex-col">
      <div className="px-4 py-5 border-b border-gray-800">
        <h1 className="text-sm font-bold text-gray-400 uppercase tracking-widest">Systems</h1>
      </div>

      <nav className="flex-1 py-2 overflow-y-auto">
        {visibleRoutes.map(route => {
          // Coming soon
          if (route.active === false) {
            return <ComingSoonItem key={route.key} route={route} />;
          }

          // Expandable (has visible sub-tabs)
          if (route.children && route.children.length > 0) {
            return <ExpandableItem key={route.key} route={route} />;
          }

          // Plain leaf link
          return <LeafItem key={route.key} route={route} />;
        })}
      </nav>

      {/* User footer */}
      {user && (
        <div className="border-t border-gray-800 p-3">
          <div className="flex items-center gap-2.5">
            {user.picture ? (
              <img
                src={user.picture}
                alt={user.name}
                className="w-7 h-7 rounded-full flex-shrink-0"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-7 h-7 rounded-full bg-blue-600 flex items-center justify-center flex-shrink-0">
                <span className="text-xs font-medium text-white">{user.name[0]}</span>
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-gray-200 truncate">{user.name}</p>
              <p className="text-xs text-gray-500 truncate">{user.email}</p>
            </div>
            <button
              onClick={logout}
              className="p-1 rounded hover:bg-gray-800 text-gray-500 hover:text-gray-300 transition-colors flex-shrink-0"
              title="Sign out"
            >
              <LogOut size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
