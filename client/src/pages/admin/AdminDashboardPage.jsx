import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Clock,
  DollarSign,
  Globe,
  Store,
  ArrowRight,
  Monitor,
  Boxes,
  TrendingUp,
  CreditCard,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { formatCurrency, formatDateTime, getOrderStatusPill } from '../../lib/format';

export default function AdminDashboardPage() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest('/analytics/summary')
      .then((res) => setSummary(res))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
          {[...Array(5)].map((_, i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-2xl bg-white border border-slate-200"
            />
          ))}
        </div>
      </div>
    );
  }

  const kpis = summary?.kpis || {};
  const dailyTrend = summary?.dailyTrend || [];
  const maxDaily = Math.max(1, ...dailyTrend.map((d) => d.total));
  const totalRev = Math.max(1, kpis.totalCombinedRevenue || 0);
  const onlinePct = Math.round(((kpis.totalOnlineSales || 0) / totalRev) * 100);
  const posPct = 100 - onlinePct;

  const cards = [
    {
      label: "Today's Online Sales",
      value: formatCurrency(kpis.todayOnlineSales),
      icon: Globe,
      accent: 'text-blue-600 bg-blue-50',
    },
    {
      label: "Today's Offline POS",
      value: formatCurrency(kpis.todayPosSales),
      icon: Store,
      accent: 'text-emerald-600 bg-emerald-50',
    },
    {
      label: 'Combined Today',
      value: formatCurrency(kpis.combinedTodayRevenue),
      icon: DollarSign,
      accent: 'text-slate-900 bg-slate-100',
    },
    {
      label: 'Low Stock Alerts',
      value: kpis.lowStockCount ?? 0,
      icon: AlertTriangle,
      accent: 'text-amber-600 bg-amber-50',
    },
    {
      label: 'Pending Online Orders',
      value: kpis.pendingOnlineOrders ?? 0,
      icon: Clock,
      accent: 'text-indigo-600 bg-indigo-50',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Operations Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Unified real-time analytics across online storefront and in-store POS.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/pos"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Monitor className="h-4 w-4" />
            Open POS
          </Link>
          <Link
            to="/admin/inventory"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Boxes className="h-4 w-4" />
            Manage Inventory
          </Link>
        </div>
      </div>

      {/* Primary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{card.label}</span>
                <div className={`rounded-lg p-2 ${card.accent}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold text-slate-900">{card.value}</p>
            </div>
          );
        })}
      </div>

      {/* Secondary Business Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs text-slate-500">All-Time Revenue</span>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {formatCurrency(kpis.totalCombinedRevenue)}
          </p>
          <span className="text-[11px] text-slate-400">
            {kpis.totalOrdersCount || 0} completed/active orders
          </span>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs text-slate-500">Channel Split (Online / POS)</span>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 flex">
            <div className="bg-blue-600 h-full" style={{ width: `${onlinePct}%` }} />
            <div className="bg-emerald-500 h-full" style={{ width: `${posPct}%` }} />
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">
            <span>Online: {onlinePct}%</span>
            <span>POS: {posPct}%</span>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs text-slate-500">Inventory Retail Valuation</span>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {formatCurrency(kpis.inventoryRetailValue)}
          </p>
          <span className="text-[11px] text-slate-400">
            Across {kpis.totalProducts || 0} SKUs
          </span>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs text-slate-500">Inventory Cost Valuation</span>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {formatCurrency(kpis.inventoryCostValue)}
          </p>
          <span className="text-[11px] text-rose-600 font-medium">
            {kpis.outOfStockCount || 0} out of stock
          </span>
        </div>
      </div>

      {/* 7-Day Revenue Trend + Top Products & Payment Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-slate-500" />
              <h2 className="text-base font-semibold text-slate-900">
                7-Day Revenue Trend
              </h2>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-blue-600" /> Online
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> POS
              </span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-3 items-end h-48 pt-4">
            {dailyTrend.map((day) => {
              const onlineH = Math.round((day.online / maxDaily) * 140);
              const posH = Math.round((day.pos / maxDaily) * 140);
              return (
                <div key={day.date} className="flex flex-col items-center gap-1.5">
                  <span className="text-[10px] font-medium text-slate-500">
                    {day.total > 0 ? formatCurrency(day.total) : '₹0'}
                  </span>
                  <div className="w-full max-w-[36px] h-36 flex flex-col justify-end rounded-lg bg-slate-50 overflow-hidden p-1 gap-0.5">
                    {posH > 0 && (
                      <div
                        className="w-full rounded-sm bg-emerald-500 transition-all"
                        style={{ height: `${Math.max(4, posH)}px` }}
                        title={`POS: ${formatCurrency(day.pos)}`}
                      />
                    )}
                    {onlineH > 0 && (
                      <div
                        className="w-full rounded-sm bg-blue-600 transition-all"
                        style={{ height: `${Math.max(4, onlineH)}px` }}
                        title={`Online: ${formatCurrency(day.online)}`}
                      />
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500 text-center">
                    {day.label.split(',')[0]}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 mb-3">
              Top Selling Products
            </h2>
            {(summary?.topProducts || []).length === 0 ? (
              <p className="text-xs text-slate-400">No sales recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {summary.topProducts.map((p, idx) => (
                  <div
                    key={p.product_id || idx}
                    className="flex items-center justify-between text-xs"
                  >
                    <div className="min-w-0 pr-2">
                      <span className="font-semibold text-slate-800 block truncate">
                        {p.product_name}
                      </span>
                      <span className="text-slate-400">{p.units_sold} units sold</span>
                    </div>
                    <span className="font-bold text-slate-900 shrink-0">
                      {formatCurrency(p.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-slate-100 pt-4">
            <div className="flex items-center gap-1.5 mb-2.5">
              <CreditCard className="h-4 w-4 text-slate-400" />
              <h3 className="text-sm font-semibold text-slate-900">Payment Methods</h3>
            </div>
            {(summary?.paymentBreakdown || []).length === 0 ? (
              <p className="text-xs text-slate-400">No payments recorded yet.</p>
            ) : (
              <div className="space-y-1.5">
                {summary.paymentBreakdown.map((pm) => (
                  <div key={pm.method} className="flex justify-between text-xs">
                    <span className="uppercase font-medium text-slate-600">{pm.method}</span>
                    <span className="font-semibold text-slate-900">
                      {formatCurrency(pm.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Transactions + Low Stock Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Recent Transactions
            </h2>
            <Link
              to="/admin/orders"
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-900"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                  <th className="py-2.5 pr-3">Order #</th>
                  <th className="py-2.5 pr-3">Channel</th>
                  <th className="py-2.5 pr-3">Customer</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(summary?.recentOrders || []).map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-3 font-mono text-xs font-semibold text-slate-900">
                      {order.order_number}
                      <span className="block font-sans font-normal text-[11px] text-slate-400">
                        {formatDateTime(order.created_at)}
                      </span>
                    </td>
                    <td className="py-3 pr-3">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {order.channel === 'offline_pos' ? 'POS' : 'Online'}
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-xs text-slate-700">
                      {order.walkin_customer_name ||
                        order.customer?.full_name ||
                        order.customer?.email ||
                        'Walk-in'}
                    </td>
                    <td className="py-3 pr-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${getOrderStatusPill(
                          order.order_status
                        )}`}
                      >
                        {order.order_status}
                      </span>
                    </td>
                    <td className="py-3 text-right font-semibold text-slate-900">
                      {formatCurrency(order.total_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">Low Stock Alerts</h2>
            <Link
              to="/admin/inventory"
              className="text-xs font-semibold text-slate-700 hover:text-slate-900"
            >
              Manage
            </Link>
          </div>

          {(summary?.lowStockProducts || []).length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              All products are adequately stocked.
            </p>
          ) : (
            <div className="space-y-2.5">
              {summary.lowStockProducts.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5"
                >
                  <div className="min-w-0 pr-3">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {item.name}
                    </p>
                    <p className="font-mono text-[11px] text-slate-400">{item.sku}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      item.stock_quantity === 0
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {item.stock_quantity} left
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
