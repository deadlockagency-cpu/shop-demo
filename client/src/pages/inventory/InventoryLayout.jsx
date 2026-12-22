import { NavLink, Outlet } from 'react-router-dom';
import {
  Boxes,
  AlertTriangle,
  Tags,
  ClipboardList,
  BarChart3,
} from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';

export default function InventoryLayout() {
  const { products } = useInventory();
  const lowCount = products.filter(
    (p) => p.stock_quantity <= p.low_stock_threshold
  ).length;

  const navItems = [
    { to: '/inventory', label: 'All Products', icon: Boxes, end: true },
    {
      to: '/inventory/low-stock',
      label: 'Low Stock & Reorder',
      icon: AlertTriangle,
      badge: lowCount,
    },
    { to: '/inventory/categories', label: 'Categories', icon: Tags },
    { to: '/inventory/valuation', label: 'Stock Valuation', icon: BarChart3 },
    { to: '/inventory/logs', label: 'Stock Audit Log', icon: ClipboardList },
  ];

  return (
    <div className="no-print mx-auto max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-col md:flex-row gap-6">
        <aside className="w-full md:w-60 shrink-0">
          <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <p className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Inventory
            </p>
            <nav className="space-y-1">
              {navItems.map(({ to, label, icon: Icon, end, badge }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`
                  }
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" />
                    {label}
                  </span>
                  {badge > 0 && (
                    <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white">
                      {badge}
                    </span>
                  )}
                </NavLink>
              ))}
            </nav>
          </div>
        </aside>

        <main className="flex-1 min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
