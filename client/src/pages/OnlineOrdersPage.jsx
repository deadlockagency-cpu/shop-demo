import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  RefreshCw,
  FileText,
  Package,
  MapPin,
  Phone,
  Mail,
  CheckCircle2,
  Truck,
  Clock,
  XCircle,
  Download,
  ArrowRight,
  CreditCard,
  AlertTriangle,
  BellRing,
  CheckSquare,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useInventory } from '../context/InventoryContext';
import { formatCurrency, formatDateTime, getOrderStatusPill } from '../lib/format';
import InvoiceModal from '../components/InvoiceModal';

const NEXT_STEP = {
  pending: { status: 'processing', label: 'Confirm Order', icon: CheckCircle2 },
  processing: { status: 'shipped', label: 'Mark Shipped', icon: Truck },
  shipped: { status: 'delivered', label: 'Confirm Delivered', icon: CheckCircle2 },
};

function getSlaInfo(order, nowMs) {
  const createdMs = new Date(order.created_at).getTime();
  const elapsedMs = Math.max(0, nowMs - createdMs);
  const elapsedHours = elapsedMs / (1000 * 60 * 60);

  if (order.order_status === 'pending') {
    const remainingMs = 24 * 3600 * 1000 - elapsedMs;
    const overdue = remainingMs <= 0;
    const absH = Math.floor(Math.abs(remainingMs) / 3600000);
    const absM = Math.floor((Math.abs(remainingMs) % 3600000) / 60000);
    return {
      overdue,
      urgent: overdue || remainingMs < 6 * 3600 * 1000,
      label: overdue
        ? `Confirmation overdue by ${absH}h ${absM}m`
        : `${absH}h ${absM}m left to confirm (24h SLA)`,
    };
  }

  if (order.order_status === 'processing') {
    const remainingMs = 48 * 3600 * 1000 - elapsedMs;
    const overdue = remainingMs <= 0;
    const absH = Math.floor(Math.abs(remainingMs) / 3600000);
    const days = Math.floor(absH / 24);
    const hrs = absH % 24;
    const timeStr = days > 0 ? `${days}d ${hrs}h` : `${hrs}h`;
    return {
      overdue,
      urgent: overdue || remainingMs < 12 * 3600 * 1000,
      label: overdue
        ? `Pack & Ship overdue by ${timeStr}`
        : `${timeStr} left to ship (2-day SLA)`,
    };
  }

  if (order.order_status === 'shipped') {
    const daysInTransit = Math.floor(elapsedHours / 24);
    const needsCheckIn = elapsedHours >= 72; // 3+ days reminder
    return {
      overdue: needsCheckIn,
      urgent: needsCheckIn,
      label: needsCheckIn
        ? `Delivery check-in reminder (${daysInTransit}d in transit)`
        : `In transit (${daysInTransit}d ${Math.floor(elapsedHours % 24)}h) — awaiting delivery`,
    };
  }

  return null;
}

export default function OnlineOrdersPage() {
  const { isAdmin } = useAuth();
  const { products, refreshInventory } = useInventory();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeStage, setActiveStage] = useState('pipeline'); // 'pipeline' | 'all' | 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled'
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [packedChecks, setPackedChecks] = useState({});
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Tick SLA countdown every 60s
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const fetchOnlineOrders = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/orders?channel=online&limit=200');
      setOrders(res.orders || []);
    } catch (err) {
      setError(err.message || 'Failed to load online orders');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOnlineOrders();
  }, [fetchOnlineOrders]);

  const stats = useMemo(() => {
    let pending = 0;
    let pendingOverdue = 0;
    let processing = 0;
    let processingOverdue = 0;
    let shipped = 0;
    let deliveryCheckInNeeded = 0;
    let delivered = 0;
    let cancelled = 0;
    let revenue = 0;

    for (const o of orders) {
      const sla = getSlaInfo(o, nowMs);
      if (o.order_status === 'pending') {
        pending += 1;
        if (sla?.overdue) pendingOverdue += 1;
      } else if (o.order_status === 'processing') {
        processing += 1;
        if (sla?.overdue) processingOverdue += 1;
      } else if (o.order_status === 'shipped') {
        shipped += 1;
        if (sla?.overdue) deliveryCheckInNeeded += 1;
      } else if (['delivered', 'completed'].includes(o.order_status)) {
        delivered += 1;
      } else if (o.order_status === 'cancelled') {
        cancelled += 1;
      }

      if (o.order_status !== 'cancelled') {
        revenue += Number(o.total_amount) || 0;
      }
    }

    return {
      total: orders.length,
      pending,
      pendingOverdue,
      processing,
      processingOverdue,
      shipped,
      deliveryCheckInNeeded,
      delivered,
      cancelled,
      revenue,
    };
  }, [orders, nowMs]);

  const searchFiltered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (!term) return true;
      return (
        o.order_number.toLowerCase().includes(term) ||
        (o.customer?.full_name || '').toLowerCase().includes(term) ||
        (o.customer?.email || '').toLowerCase().includes(term) ||
        (o.customer?.phone || '').toLowerCase().includes(term) ||
        (o.shipping_address || '').toLowerCase().includes(term)
      );
    });
  }, [orders, search]);

  const pendingOrders = useMemo(
    () => searchFiltered.filter((o) => o.order_status === 'pending'),
    [searchFiltered]
  );
  const processingOrders = useMemo(
    () => searchFiltered.filter((o) => o.order_status === 'processing'),
    [searchFiltered]
  );
  const shippedOrders = useMemo(
    () => searchFiltered.filter((o) => o.order_status === 'shipped'),
    [searchFiltered]
  );

  const stageOrders = useMemo(() => {
    if (activeStage === 'all') return searchFiltered;
    return searchFiltered.filter((o) => o.order_status === activeStage);
  }, [searchFiltered, activeStage]);

  const togglePackedItem = (orderId, itemId) => {
    const key = `${orderId}:${itemId}`;
    setPackedChecks((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleUpdateStatus = async (order, nextStatus) => {
    if (
      nextStatus === 'cancelled' &&
      !window.confirm(
        `Cancel order ${order.order_number}? This will automatically restock all items.`
      )
    ) {
      return;
    }

    setBusyId(order.id);
    setError('');
    try {
      const res = await apiRequest(`/orders/${order.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ order_status: nextStatus }),
      });
      await fetchOnlineOrders();
      if (res.restocked) {
        await refreshInventory();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const exportCsv = () => {
    const list = activeStage === 'pipeline' ? searchFiltered : stageOrders;
    const headers = [
      'OrderNumber',
      'Customer',
      'Email',
      'Phone',
      'ShippingAddress',
      'PaymentMethod',
      'PaymentStatus',
      'OrderStatus',
      'Total',
      'CreatedAt',
    ];
    const rows = list.map((o) => [
      o.order_number,
      `"${(o.customer?.full_name || '').replace(/"/g, '""')}"`,
      o.customer?.email || '',
      o.customer?.phone || '',
      `"${(o.shipping_address || '').replace(/"/g, '""')}"`,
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
    a.download = `online-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderOrderCard = (order, { showPackingChecklist = false } = {}) => {
    const nextAction = NEXT_STEP[order.order_status];
    const isBusy = busyId === order.id;
    const items = order.order_items || [];
    const sla = getSlaInfo(order, nowMs);

    return (
      <div
        key={order.id}
        className={`rounded-2xl border bg-white shadow-sm overflow-hidden ${
          sla?.overdue ? 'border-rose-300 ring-1 ring-rose-200' : 'border-slate-200'
        }`}
      >
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="font-mono text-sm font-bold text-slate-900">
              {order.order_number}
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
              <Clock className="h-3.5 w-3.5" />
              {formatDateTime(order.created_at)}
            </span>
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${getOrderStatusPill(
                order.order_status
              )}`}
            >
              {order.order_status}
            </span>
            {sla && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  sla.overdue
                    ? 'bg-rose-100 text-rose-700'
                    : sla.urgent
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-slate-200/70 text-slate-700'
                }`}
              >
                {sla.overdue ? (
                  <AlertTriangle className="h-3 w-3" />
                ) : (
                  <Clock className="h-3 w-3" />
                )}
                {sla.label}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {order.order_status !== 'cancelled' && (
              <select
                disabled={isBusy}
                value={order.order_status}
                onChange={(e) => handleUpdateStatus(order, e.target.value)}
                aria-label="Change order status"
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold capitalize cursor-pointer focus:outline-none disabled:opacity-50 ${getOrderStatusPill(
                  order.order_status
                )}`}
              >
                <option value="pending">Pending (24h Confirm)</option>
                <option value="processing">Confirmed / Packing</option>
                <option value="shipped">Shipped (Check-In)</option>
                <option value="delivered">Delivered</option>
                {isAdmin && <option value="cancelled">Cancel &amp; Restock</option>}
              </select>
            )}

            {nextAction && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleUpdateStatus(order, nextAction.status)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <nextAction.icon className="h-3.5 w-3.5" />
                {nextAction.label}
                <ArrowRight className="h-3 w-3" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setSelectedOrder(order)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <FileText className="h-3.5 w-3.5" />
              Invoice
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Customer & Delivery + Quick Follow-up */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2 text-xs">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Customer &amp; Delivery
            </span>
            <p className="text-sm font-semibold text-slate-900">
              {order.customer?.full_name || 'Online Customer'}
            </p>
            {order.customer?.email && (
              <a
                href={`mailto:${order.customer.email}?subject=Update on your OmniShop order ${order.order_number}`}
                className="flex items-center gap-1.5 text-slate-600 hover:text-slate-900 hover:underline"
              >
                <Mail className="h-3.5 w-3.5 text-slate-400" />
                {order.customer.email}
              </a>
            )}
            {order.customer?.phone && (
              <a
                href={`tel:${order.customer.phone}`}
                className="flex items-center gap-1.5 text-slate-600 hover:text-slate-900 hover:underline"
              >
                <Phone className="h-3.5 w-3.5 text-slate-400" />
                {order.customer.phone}
              </a>
            )}
            <div className="flex items-start gap-1.5 pt-1 text-slate-700">
              <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
              <span>{order.shipping_address || 'No shipping address provided'}</span>
            </div>
            <div className="flex items-center gap-1.5 pt-1 text-slate-600 uppercase">
              <CreditCard className="h-3.5 w-3.5 text-slate-400" />
              <span>
                {order.payment_method} • {order.payment_status}
              </span>
            </div>
          </div>

          {/* Ordered Items (+ Optional Packing Checklist) */}
          <div className="lg:col-span-2 flex flex-col justify-between gap-3">
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {items.map((item) => {
                const liveProd = productMap.get(item.product_id);
                const isPacked = Boolean(packedChecks[`${order.id}:${item.id}`]);
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {showPackingChecklist && (
                        <button
                          type="button"
                          onClick={() => togglePackedItem(order.id, item.id)}
                          title="Mark item packed"
                          className={`rounded-md p-1 border transition-colors ${
                            isPacked
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-300 bg-white text-slate-400 hover:border-slate-500'
                          }`}
                        >
                          <CheckSquare className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <div className="h-10 w-10 shrink-0 rounded-lg bg-slate-100 overflow-hidden flex items-center justify-center">
                        {liveProd?.image_url ? (
                          <img
                            src={liveProd.image_url}
                            alt={item.product_name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Package className="h-4 w-4 text-slate-300" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <span
                          className={`font-semibold block truncate ${
                            isPacked ? 'line-through text-slate-400' : 'text-slate-900'
                          }`}
                        >
                          {item.product_name}
                        </span>
                        <span className="text-slate-500">
                          {formatCurrency(item.unit_price)} × {item.quantity}
                          {liveProd?.sku ? ` • ${liveProd.sku}` : ''}
                        </span>
                      </div>
                    </div>
                    <span className="font-bold text-slate-900 shrink-0">
                      {formatCurrency(item.line_total)}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-x-6 gap-y-1 text-xs text-slate-600 px-1">
              <span>Subtotal: {formatCurrency(order.subtotal)}</span>
              <span>Tax: {formatCurrency(order.tax_amount)}</span>
              {Number(order.discount_amount) > 0 && (
                <span className="text-emerald-700">
                  Discount: -{formatCurrency(order.discount_amount)}
                </span>
              )}
              <span className="text-sm font-bold text-slate-900">
                Total: {formatCurrency(order.total_amount)}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="no-print mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Online Orders &amp; SLA Fulfillment
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Confirm new orders within <strong>24 hours</strong>, pack &amp; ship within{' '}
            <strong>2 days</strong>, and track delivery check-ins.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={fetchOnlineOrders}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Clickable SLA Stage Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <button
          type="button"
          onClick={() => setActiveStage('pending')}
          className={`text-left rounded-2xl border p-4 shadow-sm transition-all ${
            activeStage === 'pending'
              ? 'border-amber-500 bg-amber-50/60'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <span className="text-xs font-medium text-slate-500">Confirm (24h SLA)</span>
          <p className="mt-1 text-2xl font-bold text-amber-600">{stats.pending}</p>
          <span className="text-[11px] text-rose-600 font-medium">
            {stats.pendingOverdue > 0 ? `${stats.pendingOverdue} overdue` : 'On track'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveStage('processing')}
          className={`text-left rounded-2xl border p-4 shadow-sm transition-all ${
            activeStage === 'processing'
              ? 'border-blue-500 bg-blue-50/60'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <span className="text-xs font-medium text-slate-500">Pack &amp; Ship (2d)</span>
          <p className="mt-1 text-2xl font-bold text-blue-600">{stats.processing}</p>
          <span className="text-[11px] text-rose-600 font-medium">
            {stats.processingOverdue > 0
              ? `${stats.processingOverdue} overdue`
              : 'Ready to pack'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveStage('shipped')}
          className={`text-left rounded-2xl border p-4 shadow-sm transition-all ${
            activeStage === 'shipped'
              ? 'border-indigo-500 bg-indigo-50/60'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <span className="text-xs font-medium text-slate-500">Delivery Check-In</span>
          <p className="mt-1 text-2xl font-bold text-indigo-600">{stats.shipped}</p>
          <span className="text-[11px] text-amber-700 font-medium">
            {stats.deliveryCheckInNeeded > 0
              ? `${stats.deliveryCheckInNeeded} need check-in`
              : 'In transit'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveStage('delivered')}
          className={`text-left rounded-2xl border p-4 shadow-sm transition-all ${
            activeStage === 'delivered'
              ? 'border-emerald-500 bg-emerald-50/60'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <span className="text-xs font-medium text-slate-500">Delivered</span>
          <p className="mt-1 text-2xl font-bold text-emerald-600">{stats.delivered}</p>
          <span className="text-[11px] text-slate-400">Completed</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveStage('cancelled')}
          className={`text-left rounded-2xl border p-4 shadow-sm transition-all ${
            activeStage === 'cancelled'
              ? 'border-rose-500 bg-rose-50/60'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <span className="text-xs font-medium text-slate-500">Cancelled</span>
          <p className="mt-1 text-2xl font-bold text-slate-700">{stats.cancelled}</p>
          <span className="text-[11px] text-slate-400">Restocked</span>
        </button>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs font-medium text-slate-500">Online Revenue</span>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {formatCurrency(stats.revenue)}
          </p>
          <span className="text-[11px] text-slate-400">{stats.total} total orders</span>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Search & View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, customer name, email, phone, or address..."
            className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {[
            { id: 'pipeline', label: 'Action Pipeline' },
            { id: 'all', label: `All (${orders.length})` },
            { id: 'pending', label: `Confirm (${stats.pending})` },
            { id: 'processing', label: `Pack & Ship (${stats.processing})` },
            { id: 'shipped', label: `Check-In (${stats.shipped})` },
            { id: 'delivered', label: `Delivered (${stats.delivered})` },
            { id: 'cancelled', label: `Cancelled (${stats.cancelled})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveStage(tab.id)}
              className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                activeStage === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="space-y-4">
          {[...Array(3)].map((_, i) => (
            <div
              key={i}
              className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      ) : activeStage === 'pipeline' ? (
        <div className="space-y-8">
          {/* Section 1: 24-Hour Confirmation Queue */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-800">
                  1
                </span>
                <h2 className="text-base font-bold text-slate-900">
                  Needs Confirmation (Within 24 Hours)
                </h2>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                  {pendingOrders.length}
                </span>
              </div>
            </div>

            {pendingOrders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
                All new orders have been confirmed!
              </div>
            ) : (
              <div className="space-y-3">
                {pendingOrders.map((order) => renderOrderCard(order))}
              </div>
            )}
          </section>

          {/* Section 2: Pack & Ship within 2 Days */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-800">
                  2
                </span>
                <h2 className="text-base font-bold text-slate-900">
                  Pack &amp; Ship Queue (Within 2 Days)
                </h2>
                <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
                  {processingOrders.length}
                </span>
              </div>
            </div>

            {processingOrders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
                No confirmed orders waiting to be packed &amp; shipped.
              </div>
            ) : (
              <div className="space-y-3">
                {processingOrders.map((order) =>
                  renderOrderCard(order, { showPackingChecklist: true })
                )}
              </div>
            )}
          </section>

          {/* Section 3: Delivery Check-In & Reminders */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-800">
                  3
                </span>
                <h2 className="text-base font-bold text-slate-900">
                  Delivery Check-In &amp; Reminders
                </h2>
                <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-800">
                  {shippedOrders.length}
                </span>
                {stats.deliveryCheckInNeeded > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                    <BellRing className="h-3 w-3" />
                    {stats.deliveryCheckInNeeded} check-in reminder
                  </span>
                )}
              </div>
            </div>

            {shippedOrders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
                No shipped orders currently awaiting delivery confirmation.
              </div>
            ) : (
              <div className="space-y-3">
                {shippedOrders.map((order) => renderOrderCard(order))}
              </div>
            )}
          </section>
        </div>
      ) : stageOrders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center">
          <Package className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">
            No matching online orders
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Try changing your stage tab or search query.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {stageOrders.map((order) =>
            renderOrderCard(order, {
              showPackingChecklist: order.order_status === 'processing',
            })
          )}
        </div>
      )}

      {selectedOrder && (
        <InvoiceModal
          order={selectedOrder}
          defaultMode="a4"
          onClose={() => setSelectedOrder(null)}
        />
      )}
    </div>
  );
}
