import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FileText,
  Package,
  MapPin,
  CreditCard,
  RotateCcw,
  CheckCircle2,
  Clock,
  Truck,
  XCircle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useInventory } from '../context/InventoryContext';
import { useCart } from '../context/CartContext';
import { formatCurrency, formatDateTime, getOrderStatusPill } from '../lib/format';
import InvoiceModal from '../components/InvoiceModal';

const ORDER_STEPS = [
  { key: 'pending', label: 'Order Placed', icon: Clock },
  { key: 'processing', label: 'Packing', icon: Package },
  { key: 'shipped', label: 'Shipped', icon: Truck },
  { key: 'delivered', label: 'Delivered', icon: CheckCircle2 },
];

export default function MyOrdersPage() {
  const { products } = useInventory();
  const { addToCart } = useCart();
  const navigate = useNavigate();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [expandedIds, setExpandedIds] = useState({});
  const [selectedOrder, setSelectedOrder] = useState(null);

  useEffect(() => {
    apiRequest('/orders?mine=true')
      .then((res) => {
        const list = res.orders || [];
        setOrders(list);
        // Auto-expand the most recent order
        if (list.length > 0) {
          setExpandedIds({ [list[0].id]: true });
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const stats = useMemo(() => {
    let totalSpent = 0;
    let activeCount = 0;
    let deliveredCount = 0;

    for (const o of orders) {
      if (o.order_status !== 'cancelled') {
        totalSpent += Number(o.total_amount) || 0;
      }
      if (['pending', 'processing', 'shipped'].includes(o.order_status)) {
        activeCount += 1;
      }
      if (['delivered', 'completed'].includes(o.order_status)) {
        deliveredCount += 1;
      }
    }

    return {
      totalOrders: orders.length,
      activeCount,
      deliveredCount,
      totalSpent,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'all') return orders;
    return orders.filter((o) => o.order_status === statusFilter);
  }, [orders, statusFilter]);

  const toggleExpand = (id) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleReorder = (order) => {
    let added = 0;
    for (const item of order.order_items || []) {
      const live = productMap.get(item.product_id);
      if (live && live.is_active !== false && live.stock_quantity > 0) {
        addToCart(live, Math.min(item.quantity, live.stock_quantity));
        added += 1;
      }
    }
    if (added > 0) {
      navigate('/cart');
    }
  };

  const getStepIndex = (status) => {
    if (status === 'completed') return 3;
    const idx = ORDER_STEPS.findIndex((s) => s.key === status);
    return idx === -1 ? 0 : idx;
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Orders</h1>
          <p className="mt-1 text-sm text-slate-500">
            View every item you ordered, track delivery progress, reorder, or print invoices.
          </p>
        </div>
        <Link
          to="/"
          className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          Continue Shopping
        </Link>
      </div>

      {/* Customer Order Summary Strip */}
      <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs font-medium text-slate-500">Total Orders</span>
          <p className="mt-1 text-2xl font-bold text-slate-900">{stats.totalOrders}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs font-medium text-slate-500">In Progress</span>
          <p className="mt-1 text-2xl font-bold text-blue-600">{stats.activeCount}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs font-medium text-slate-500">Delivered</span>
          <p className="mt-1 text-2xl font-bold text-emerald-600">{stats.deliveredCount}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs font-medium text-slate-500">Total Spent</span>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {formatCurrency(stats.totalSpent)}
          </p>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="mt-6 flex items-center gap-2 overflow-x-auto pb-1">
        {['all', 'pending', 'processing', 'shipped', 'delivered', 'cancelled'].map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold capitalize transition-colors ${
              statusFilter === tab
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab === 'all' ? `All Orders (${orders.length})` : tab}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="mt-6 space-y-4">
          {[...Array(3)].map((_, i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-2xl bg-white border border-slate-200"
            />
          ))}
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center">
          <Package className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">No orders found</h3>
          <p className="mt-1 text-sm text-slate-500">
            {statusFilter === 'all'
              ? 'Your online orders will appear here once placed.'
              : `You have no ${statusFilter} orders.`}
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          {filteredOrders.map((order) => {
            const isExpanded = Boolean(expandedIds[order.id]);
            const isCancelled = order.order_status === 'cancelled';
            const currentStep = getStepIndex(order.order_status);
            const items = order.order_items || [];
            const totalUnits = items.reduce((acc, i) => acc + Number(i.quantity || 0), 0);

            return (
              <div
                key={order.id}
                className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden"
              >
                {/* Order Header */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 bg-slate-50/60 px-5 py-4">
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                    <div>
                      <span className="text-[11px] uppercase tracking-wider text-slate-400 block">
                        Order #
                      </span>
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {order.order_number}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] uppercase tracking-wider text-slate-400 block">
                        Placed On
                      </span>
                      <span className="text-xs font-medium text-slate-700">
                        {formatDateTime(order.created_at)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] uppercase tracking-wider text-slate-400 block">
                        Items
                      </span>
                      <span className="text-xs font-medium text-slate-700">
                        {totalUnits} unit{totalUnits !== 1 ? 's' : ''} ({items.length} product
                        {items.length !== 1 ? 's' : ''})
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] uppercase tracking-wider text-slate-400 block">
                        Total
                      </span>
                      <span className="text-sm font-bold text-slate-900">
                        {formatCurrency(order.total_amount)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${getOrderStatusPill(
                        order.order_status
                      )}`}
                    >
                      {order.order_status}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedOrder(order)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Invoice
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReorder(order)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reorder
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleExpand(order.id)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"
                    >
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Progress Tracker */}
                <div className="px-5 py-4 border-b border-slate-100">
                  {isCancelled ? (
                    <div className="flex items-center gap-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                      <XCircle className="h-4 w-4 shrink-0" />
                      This order was cancelled and items were restocked.
                    </div>
                  ) : (
                    <div className="grid grid-cols-4 gap-2">
                      {ORDER_STEPS.map((step, idx) => {
                        const StepIcon = step.icon;
                        const done = idx <= currentStep;
                        return (
                          <div key={step.key} className="flex flex-col items-center text-center">
                            <div
                              className={`flex h-8 w-8 items-center justify-center rounded-full border text-xs font-semibold ${
                                done
                                  ? 'border-slate-900 bg-slate-900 text-white'
                                  : 'border-slate-200 bg-slate-50 text-slate-400'
                              }`}
                            >
                              <StepIcon className="h-4 w-4" />
                            </div>
                            <span
                              className={`mt-1.5 text-[11px] font-medium ${
                                done ? 'text-slate-900' : 'text-slate-400'
                              }`}
                            >
                              {step.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Expanded Itemized Details */}
                {isExpanded && (
                  <div className="p-5 space-y-5">
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                      {items.map((item) => {
                        const liveProd = productMap.get(item.product_id);
                        return (
                          <div
                            key={item.id}
                            className="flex flex-wrap items-center justify-between gap-4 p-3.5"
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <div className="h-14 w-14 shrink-0 rounded-xl bg-slate-100 overflow-hidden flex items-center justify-center">
                                {liveProd?.image_url ? (
                                  <img
                                    src={liveProd.image_url}
                                    alt={item.product_name}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <Package className="h-6 w-6 text-slate-300" />
                                )}
                              </div>
                              <div className="min-w-0">
                                {liveProd ? (
                                  <Link
                                    to={`/product/${liveProd.id}`}
                                    className="text-sm font-semibold text-slate-900 hover:underline block truncate"
                                  >
                                    {item.product_name}
                                  </Link>
                                ) : (
                                  <span className="text-sm font-semibold text-slate-900 block truncate">
                                    {item.product_name}
                                  </span>
                                )}
                                <p className="text-xs text-slate-500">
                                  {liveProd?.sku ? `SKU: ${liveProd.sku} • ` : ''}
                                  Unit Price: {formatCurrency(item.unit_price)} × {item.quantity}
                                </p>
                              </div>
                            </div>

                            <div className="text-right">
                              <span className="text-sm font-bold text-slate-900 block">
                                {formatCurrency(item.line_total)}
                              </span>
                              {Number(item.tax_amount) > 0 && (
                                <span className="text-[11px] text-slate-400">
                                  incl. {formatCurrency(item.tax_amount)} tax
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                        <div className="flex items-start gap-2 text-slate-700">
                          <MapPin className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-semibold text-slate-900 block">
                              Shipping Address
                            </span>
                            <span>{order.shipping_address || 'In-store pickup / N/A'}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 text-slate-700 pt-1">
                          <CreditCard className="h-4 w-4 text-slate-400 shrink-0" />
                          <span>
                            Payment:{' '}
                            <strong className="uppercase">{order.payment_method}</strong> (
                            <span className="capitalize">{order.payment_status}</span>)
                          </span>
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                        <div className="flex justify-between text-slate-600">
                          <span>Subtotal</span>
                          <span>{formatCurrency(order.subtotal)}</span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                          <span>Tax</span>
                          <span>{formatCurrency(order.tax_amount)}</span>
                        </div>
                        {Number(order.discount_amount) > 0 && (
                          <div className="flex justify-between text-emerald-700">
                            <span>Discount</span>
                            <span>-{formatCurrency(order.discount_amount)}</span>
                          </div>
                        )}
                        <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                          <span>Grand Total</span>
                          <span>{formatCurrency(order.total_amount)}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {selectedOrder && (
        <InvoiceModal order={selectedOrder} onClose={() => setSelectedOrder(null)} />
      )}
    </div>
  );
}
