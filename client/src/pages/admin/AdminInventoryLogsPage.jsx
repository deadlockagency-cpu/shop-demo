import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiRequest } from '../../lib/api';
import { formatDateTime } from '../../lib/format';

const REASON_LABELS = {
  online_order: 'Online Order',
  pos_sale: 'POS Sale',
  restock: 'Restock',
  manual_adjustment: 'Manual Adjustment',
  order_cancelled: 'Order Cancelled',
};

export default function AdminInventoryLogsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const productIdFilter = searchParams.get('product_id') || '';

  const [logs, setLogs] = useState([]);
  const [reasonFilter, setReasonFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (reasonFilter !== 'all') params.set('reason', reasonFilter);
    if (productIdFilter) params.set('product_id', productIdFilter);
    const qs = params.toString() ? `?${params.toString()}` : '';

    apiRequest(`/inventory/logs${qs}`)
      .then((res) => setLogs(res.logs || []))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, [reasonFilter, productIdFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Stock Movement Audit Log
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Immutable trail of every online sale, POS bill, restock, and cancellation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {productIdFilter && (
            <button
              type="button"
              onClick={() => {
                searchParams.delete('product_id');
                setSearchParams(searchParams);
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Show All Products
            </button>
          )}
          <select
            value={reasonFilter}
            onChange={(e) => setReasonFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-700 focus:border-slate-900 focus:outline-none"
          >
            <option value="all">All Movements</option>
            <option value="online_order">Online Orders</option>
            <option value="pos_sale">POS Sales</option>
            <option value="restock">Restocks</option>
            <option value="manual_adjustment">Manual Adjustments</option>
            <option value="order_cancelled">Order Cancellations</option>
          </select>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3 text-right">Change</th>
                <th className="px-4 py-3 text-right">Prev → New</th>
                <th className="px-4 py-3">Reference / Note</th>
                <th className="px-4 py-3">By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                    Loading audit logs...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                    No inventory logs found.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(log.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-900 block">
                        {log.products?.name || 'Deleted Product'}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {log.products?.sku || ''}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        {REASON_LABELS[log.reason] || log.reason}
                      </span>
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono font-semibold ${
                        log.change_amount > 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {log.change_amount > 0 ? `+${log.change_amount}` : log.change_amount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-600">
                      {log.previous_stock} → {log.new_stock}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {log.reference_id || '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {log.profiles?.full_name || log.profiles?.email || 'System'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
