import { ChevronRight } from 'lucide-react';

export interface BreadcrumbItem {
  name: string;
  [key: string]: unknown;
}

interface BreadcrumbProps {
  items: BreadcrumbItem[];
  onNavigate: (item: BreadcrumbItem, index: number) => void;
}

export default function Breadcrumb({ items, onNavigate }: BreadcrumbProps) {
  return (
    <nav className="flex items-center gap-1 text-sm">
      {items.map((item, i) => (
        <span key={i} className="flex items-center gap-1">
          {i > 0 && <ChevronRight size={14} className="text-gray-600" />}
          <button
            onClick={() => onNavigate(item, i)}
            className={`px-1 py-0.5 rounded transition-colors ${
              i === items.length - 1
                ? 'text-gray-200 cursor-default'
                : 'text-gray-400 hover:text-gray-200 hover:bg-gray-700'
            }`}
          >
            {item.name}
          </button>
        </span>
      ))}
    </nav>
  );
}
