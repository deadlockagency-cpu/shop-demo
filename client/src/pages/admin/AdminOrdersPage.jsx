import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Search,
  ChevronDown,
  ChevronUp,
  Download,
  ArrowRight,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useInventory } from '../../context/InventoryContext';
import { formatCurrency, formatDateTime, getOrderStatusPill } from '../../lib/format';
import InvoiceModal from '../../components/InvoiceModal';

const NEXT_STATUS_ACTION = {
  pending: { next: 'processing', label: 'Start Processing' },
  processing: { next: 'shipped', label: 'Mark Shipped' },
  shipped: { next: 'delivered', label: 'Mark Delivered' },
};

export default function AdminOrdersPage() {
  const { refreshInventory } = useInventory();
  const [orders, setOrders] = useState([]);
  const [channel, setChannel] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (channel !== 'all') params.set('channel', channel);
      if (statusFilter !== 'all') params.set('order_status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await apiRequest(`/orders?${params.toString()}`);
      setOrders(res.orders || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [channel, statusFilter, search]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const orderStats = useMemo(() => {
    let onlineCount = 0;
    let posCount = 0;
    let revenue = 0;
    for (const o of orders) {
      if (o.channel === 'online') onlineCount += 1;
      else posCount += 1;
      if (o.order_status !== 'cancelled') revenue += Number(o.total_amount) || 0;
    }
    return { total: orders.length, onlineCount, posCount, revenue };
  }, [orders]);

  const handleStatusChange = async (order, nextStatus) => {
    if (nextStatus === order.order_status) return;
    if (
      nextStatus === 'cancelled' &&
      !window.confirm(
        `Cancel order ${order.order_number}? This will automatically restock all items.`
      )
    ) {
      return;
    }

    setError('');
    try {
      const res = await apiRequest(`/orders/${order.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ order_status: nextStatus }),
      });
      await fetchOrders();
      if (res.restocked) {
        await refreshInventory();
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const exportCsv = () => {
    const headers = ['OrderNumber', 'Channel', 'Customer', 'PaymentMethod', 'PaymentStatus', 'OrderStatus', 'Total', 'CreatedAt'];
    const rows = orders.map((o) => [
      o.order_number,
      o.channel,
      `"${(o.walkin_customer_name || o.customer?.full_name || o.customer?.email || 'Walk-in').replace(/"/g, '""')}"`,
      o.payment_method,
      o.payment_status,
      o.order_status,
      o.total_amount,
      o.created_at,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Unified Order Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage online storefront orders and offline POS invoices in one place.
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Download className="h-4 w-4" />
          Export CSV
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs text-slate-500">Matching Orders</span>
          <p className="mt-1 text-xl font-bold text-slate-900">{orderStats.total}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs text-slate-500">Online Orders</span>
          <p className="mt-1 text-xl font-bold text-blue-600">{orderStats.onlineCount}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs text-slate-500">Offline POS Bills</span>
          <p className="mt-1 text-xl font-bold text-emerald-600">{orderStats.posCount}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs text-slate-500">Active Order Value</span>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {formatCurrency(orderStats.revenue)}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice # or customer..."
            className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>

        <select
          value={channel}
          onChange={(e) => setChannel(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-700"
        >
          <option value="all">All Channels</option>
          <option value="online">Online Store</option>
          <option value="offline_pos">Offline POS</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-700"
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="processing">Processing</option>
          <option value="shipped">Shipped</option>
          <option value="delivered">Delivered</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <th className="px-4 py-3">Order #</th>
                <th className="px-4 py-3">Channel</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                    Loading orders...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                    No matching orders found.
                  </td>
                </tr>
              ) : (
                orders.map((order) => {
                  const isExpanded = expandedId === order.id;
                  const nextAction = NEXT_STATUS_ACTION[order.order_status];

                  return (
                    <Fragment key={order.id}>
                      <tr className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <span className="font-mono text-xs font-bold text-slate-900 block">
                            {order.order_number}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {formatDateTime(order.created_at)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                            {order.channel === 'offline_pos' ? 'POS' : 'Online'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {order.walkin_customer_name ||
                            order.customer?.full_name ||
                            order.customer?.email ||
                            'Walk-in Customer'}
                        </td>
                        <td className="px-4 py-3 text-xs uppercase text-slate-600">
                          {order.payment_method} ({order.payment_status})
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-900">
                          {formatCurrency(order.total_amount)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <select
                              disabled={order.order_status === 'cancelled'}
                              value={order.order_status}
                              onChange={(e) => handleStatusChange(order, e.target.value)}
                              className={`rounded-full border px-2.5 py-1 text-xs font-medium capitalize ${getOrderStatusPill(
                                order.order_status
                              )} disabled:opacity-75`}
                            >
                              <option value="pending">pending</option>
                              <option value="processing">processing</option>
                              <option value="shipped">shipped</option>
                              <option value="delivered">delivered</option>
                              <option value="completed">completed</option>
                              <option value="cancelled">cancelled</option>
                            </select>
                            {nextAction && order.channel === 'online' && (
                              <button
                                type="button"
                                onClick={() => handleStatusChange(order, nextAction.next)}
                                className="hidden xl:inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                              >
                                {nextAction.label}
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setSelectedOrder(order)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              Invoice
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedId(isExpanded ? null : order.id)
                              }
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                            >
                              {isExpanded ? (
                                <ChevronUp className="h-4 w-4" />
                              ) : (
                                <ChevronDown className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-50/70">
                          <td colSpan={7} className="px-6 py-4">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                              <div className="md:col-span-2 space-y-1.5">
                                <span className="font-semibold text-slate-900 block">
                                  Order Items ({(order.order_items || []).length})
                                </span>
                                <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                                  {(order.order_items || []).map((item) => (
                                    <div
                                      key={item.id}
                                      className="flex justify-between px-3 py-2"
                                    >
                                      <span className="text-slate-800 font-medium">
                                        {item.product_name} × {item.quantity}
                                      </span>
                                      <span className="font-semibold text-slate-900">
                                        {formatCurrency(item.line_total)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                              <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5">
                                <span className="font-semibold text-slate-900 block">
                                  Delivery &amp; Contact
                                </span>
                                <p className="text-slate-600">
                                  {order.shipping_address || 'In-store POS transaction'}
                                </p>
                                {(order.walkin_customer_phone ||
                                  order.customer?.phone) && (
                                  <p className="text-slate-500">
                                    Phone:{' '}
                                    {order.walkin_customer_phone ||
                                      order.customer?.phone}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedOrder && (
        <InvoiceModal
          order={selectedOrder}
          defaultMode={selectedOrder.channel === 'offline_pos' ? 'thermal' : 'a4'}
          onClose={() => setSelectedOrder(null)}
        />
      )}
    </div>
  );
}
