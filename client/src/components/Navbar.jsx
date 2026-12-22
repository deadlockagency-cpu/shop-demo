import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ShoppingBag,
  Store,
  Monitor,
  LayoutDashboard,
  LogOut,
  User,
  Package,
  Globe,
  Boxes,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useInventory } from '../context/InventoryContext';
import { apiRequest } from '../lib/api';

export default function Navbar() {
  const { isAuthenticated, profile, role, isAdmin, isStaff, signOut } = useAuth();
  const { itemCount } = useCart();
  const { products } = useInventory();
  const navigate = useNavigate();
  const location = useLocation();
  const [pendingOnlineCount, setPendingOnlineCount] = useState(0);
  const lowStockCount = products.filter(
    (p) => p.stock_quantity <= p.low_stock_threshold
  ).length;

  useEffect(() => {
    if (!isStaff) {
      setPendingOnlineCount(0);
      return;
    }

    let active = true;
    const fetchPendingCount = () => {
      apiRequest('/orders?channel=online&limit=100')
        .then((res) => {
          if (!active) return;
          const count = (res.orders || []).filter((o) =>
            ['pending', 'processing'].includes(o.order_status)
          ).length;
          setPendingOnlineCount(count);
        })
        .catch(() => {});
    };

    fetchPendingCount();
    const interval = setInterval(fetchPendingCount, 30000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [isStaff, location.pathname]);

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <header className="no-print sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2.5 text-slate-900">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Store className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <span className="text-base font-bold tracking-tight">OmniShop</span>
              <span className="block text-[11px] font-medium text-slate-500">
                Unified Retail
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-slate-100 text-slate-900'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`
              }
            >
              Storefront
            </NavLink>
            {isAuthenticated && role === 'customer' && (
              <NavLink
                to="/my-orders"
                className={({ isActive }) =>
                  `rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-slate-100 text-slate-900'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`
                }
              >
                My Orders
              </NavLink>
            )}
            {isStaff && (
              <NavLink
                to="/pos"
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`
                }
              >
                <Monitor className="h-4 w-4" />
                POS Terminal
              </NavLink>
            )}
            {isStaff && (
              <NavLink
                to="/online-orders"
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`
                }
              >
                <Globe className="h-4 w-4" />
                Online Orders
                {pendingOnlineCount > 0 && (
                  <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-500 px-1.5 text-[11px] font-bold text-white">
                    {pendingOnlineCount}
                  </span>
                )}
              </NavLink>
            )}
            {isAdmin && (
              <NavLink
                to="/inventory"
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`
                }
              >
                <Boxes className="h-4 w-4" />
                Inventory
                {lowStockCount > 0 && (
                  <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1.5 text-[11px] font-bold text-white">
                    {lowStockCount}
                  </span>
                )}
              </NavLink>
            )}
            {isAdmin && (
              <NavLink
                to="/admin"
                end
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`
                }
              >
                <LayoutDashboard className="h-4 w-4" />
                Admin
              </NavLink>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to="/cart"
            className="relative inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="hidden sm:inline">Cart</span>
            {itemCount > 0 && (
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-slate-900 px-1.5 text-xs font-semibold text-white">
                {itemCount}
              </span>
            )}
          </Link>

          {isAuthenticated ? (
            <div className="flex items-center gap-2">
              <Link
                to={isAdmin ? '/admin' : isStaff ? '/pos' : '/my-orders'}
                className="hidden sm:flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <User className="h-3.5 w-3.5 text-slate-500" />
                <span className="max-w-[120px] truncate">
                  {profile?.full_name || profile?.email || 'Account'}
                </span>
                <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-700">
                  {role}
                </span>
              </Link>
              <button
                onClick={handleSignOut}
                title="Sign out"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Sign in
              </Link>
              <Link
                to="/register"
                className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-slate-800"
              >
                Register
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Secondary Nav */}
      <div className="flex md:hidden items-center gap-2 overflow-x-auto border-t border-slate-100 px-4 py-2 text-xs">
        <NavLink to="/" end className="rounded-md px-2.5 py-1 font-medium text-slate-700 bg-slate-100 shrink-0">
          Store
        </NavLink>
        {isAuthenticated && role === 'customer' && (
          <NavLink to="/my-orders" className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium text-slate-700 bg-slate-100 shrink-0">
            <Package className="h-3.5 w-3.5" /> Orders
          </NavLink>
        )}
        {isStaff && (
          <NavLink to="/pos" className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium text-slate-700 bg-slate-100 shrink-0">
            <Monitor className="h-3.5 w-3.5" /> POS
          </NavLink>
        )}
        {isStaff && (
          <NavLink to="/online-orders" className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium text-slate-700 bg-slate-100 shrink-0">
            <Globe className="h-3.5 w-3.5" /> Online Orders
            {pendingOnlineCount > 0 && (
              <span className="rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-white">
                {pendingOnlineCount}
              </span>
            )}
          </NavLink>
        )}
        {isAdmin && (
          <NavLink to="/inventory" className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium text-slate-700 bg-slate-100 shrink-0">
            <Boxes className="h-3.5 w-3.5" /> Inventory
            {lowStockCount > 0 && (
              <span className="rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">
                {lowStockCount}
              </span>
            )}
          </NavLink>
        )}
        {isAdmin && (
          <NavLink to="/admin" end className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium text-slate-700 bg-slate-100 shrink-0">
            <LayoutDashboard className="h-3.5 w-3.5" /> Admin
          </NavLink>
        )}
      </div>
    </header>
  );
}
