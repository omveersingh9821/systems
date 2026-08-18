/**
 * DocsHub — Central documentation index.
 *
 * Automatically lists every active service in routeConfig that has a 'docs'
 * child route. No manual registration needed — adding a docs child to a service
 * makes it appear here automatically.
 */
import { useNavigate } from 'react-router-dom';
import { BookOpen, ArrowRight, ChevronRight } from 'lucide-react';
import { routeConfig } from '../../config/routes';
import { getRoutesWithDocs } from '../../config/routeUtils';

export default function DocsHubPage() {
  const navigate = useNavigate();

  // Auto-collected from routeConfig — no manual list needed
  const servicesWithDocs = getRoutesWithDocs(routeConfig);

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-5xl mx-auto px-6 py-8 space-y-8">

        {/* Header */}
        <div className="bg-gradient-to-br from-blue-600/10 to-purple-600/10 border border-gray-800 rounded-2xl p-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center flex-shrink-0">
              <BookOpen size={22} className="text-blue-400" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-gray-100 mb-1">System Design Docs</h1>
              <p className="text-sm text-gray-400 leading-relaxed">
                Architecture, schema design, API reference, and flow diagrams for every service.
                Documentation is automatically indexed from the route configuration — adding a new
                service with a <span className="font-mono text-blue-400">docs</span> sub-route
                makes it appear here instantly.
              </p>
              <div className="flex gap-4 mt-4">
                <div className="text-center">
                  <p className="text-2xl font-bold text-blue-400">{servicesWithDocs.length}</p>
                  <p className="text-[10px] text-gray-500 uppercase tracking-wider">Services</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Service cards — auto-generated from routeConfig */}
        <div>
          <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-4">
            Services
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {servicesWithDocs.map(service => {
              const Icon = service.icon;
              const docsPath = `${service.path}/docs`;

              return (
                <button
                  key={service.key}
                  onClick={() => navigate(docsPath)}
                  className="group text-left bg-gray-900 border border-gray-800 hover:border-gray-700 rounded-xl p-5 transition-all hover:bg-gray-800/50"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-blue-600/15 border border-blue-500/20 flex items-center justify-center flex-shrink-0">
                        {Icon && <Icon size={16} className="text-blue-400" />}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-200">{service.label}</p>
                        {service.metadata?.description && (
                          <p className="text-[11px] text-gray-500 mt-0.5">{String(service.metadata.description)}</p>
                        )}
                      </div>
                    </div>
                    <ArrowRight
                      size={15}
                      className="text-gray-600 group-hover:text-blue-400 group-hover:translate-x-0.5 transition-all mt-0.5 flex-shrink-0"
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* How to add a new service */}
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <ChevronRight size={14} className="text-emerald-400" />
            <h2 className="text-xs font-semibold text-gray-300 uppercase tracking-wider">
              How to add a new service
            </h2>
          </div>
          <div className="space-y-3 text-xs text-gray-500">
            {[
              {
                step: '1',
                desc: 'Add an entry to routeConfig in src/config/routes.tsx with a unique key, path, label, icon, and component.',
                code: "{ key: 'myservice', path: '/myservice', label: 'My Service', component: MyServicePage, showInSidebar: true }",
              },
              {
                step: '2',
                desc: "Set permission to the key string your Auth Service enforces. The Auth Service decides if the user holds it — the frontend never hardcodes that value.",
                code: "permission: 'myservice:read'   // key reference only — evaluated by Auth Service at runtime",
              },
              {
                step: '3',
                desc: "Add a child route with path: 'docs'. The service appears in this hub automatically.",
                code: "children: [{ key: 'myservice.docs', path: 'docs', label: 'Docs', icon: BookOpen, showInSidebar: true }]",
              },
              {
                step: '4',
                desc: 'Add the new permission strings to the policy editor list in src/pages/RBAC/index.tsx (ALL_PERMISSIONS). This is a UI catalog only — the Auth Service backend enforces what the strings actually mean.',
              },
            ].map(({ step, desc, code }) => (
              <div key={step} className="flex gap-3">
                <div className="w-5 h-5 rounded-full bg-blue-600/20 border border-blue-500/30 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <span className="text-[10px] font-bold text-blue-400">{step}</span>
                </div>
                <div>
                  <p className="text-gray-400">{desc}</p>
                  {code && (
                    <pre className="mt-1.5 p-2 rounded bg-gray-800 font-mono text-[10px] text-gray-500 overflow-x-auto whitespace-pre-wrap">
                      {code}
                    </pre>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}
