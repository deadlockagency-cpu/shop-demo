import { useMemo, useState } from 'react';
import { AlertTriangle, Download, Plus, Printer, CheckCircle2 } from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import { apiRequest } from '../../lib/api';
import { formatCurrency } from '../../lib/format';

export default function InventoryLowStockPage() {
  const { products, refreshInventory } = useInventory();
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const lowItems = useMemo(() => {
    return products
      .filter((p) => p.stock_quantity <= p.low_stock_threshold)
      .sort((a, b) => a.stock_quantity - b.stock_quantity);
  }, [products]);

  const handleQuickRestock = async (product, qty) => {
    setBusyId(product.id);
    setError('');
    try {
      await apiRequest('/inventory/adjust', {
        method: 'POST',
        body: JSON.stringify({
          product_id: product.id,
          change_amount: qty,
          reason: 'restock',
          note: `Low-stock reorder (+${qty})`,
        }),
      });
      await refreshInventory();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const exportReorderCsv = () => {
    const headers = ['SKU', 'Product', 'Category', 'CurrentStock', 'Threshold', 'SuggestedReorderQty', 'UnitCost', 'EstimatedReorderCost'];
    const rows = lowItems.map((p) => {
      const target = Math.max(p.low_stock_threshold * 3, 15);
      const suggested = Math.max(1, target - p.stock_quantity);
      const estCost = (suggested * (Number(p.cost_price) || 0)).toFixed(2);
      return [
        p.sku,
        `"${(p.name || '').replace(/"/g, '""')}"`,
        `"${(p.categories?.name || '').replace(/"/g, '""')}"`,
        p.stock_quantity,
        p.low_stock_threshold,
        suggested,
        p.cost_price || 0,
        estCost,
      ];
    });
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reorder-list-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Low Stock &amp; Reorder Queue
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Products at or below their alert threshold with suggested supplier reorder quantities.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" />
            Print Sheet
          </button>
          <button
            type="button"
            disabled={lowItems.length === 0}
            onClick={exportReorderCsv}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Export Reorder CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {lowItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-16 text-center shadow-sm">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">
            All stock levels are healthy
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            No products are currently below their low-stock threshold.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3 text-right">Current</th>
                  <th className="px-4 py-3 text-right">Threshold</th>
                  <th className="px-4 py-3 text-right">Suggested Reorder</th>
                  <th className="px-4 py-3 text-right">Est. Cost</th>
                  <th className="px-4 py-3 text-right">Quick Restock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lowItems.map((item) => {
                  const target = Math.max(item.low_stock_threshold * 3, 15);
                  const suggested = Math.max(1, target - item.stock_quantity);
                  const estCost = suggested * (Number(item.cost_price) || 0);
                  const isBusy = busyId === item.id;

                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <AlertTriangle
                            className={`h-4 w-4 shrink-0 ${
                              item.stock_quantity === 0 ? 'text-rose-600' : 'text-amber-500'
                            }`}
                          />
                          <div>
                            <span className="font-semibold text-slate-900 block">
                              {item.name}
                            </span>
                            <span className="font-mono text-[11px] text-slate-400">
                              {item.sku} {item.categories?.name ? `• ${item.categories.name}` : ''}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${
                            item.stock_quantity === 0
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {item.stock_quantity}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-500">
                        {item.low_stock_threshold}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900">
                        +{suggested} units
                      </td>
                      <td className="px-4 py-3 text-right text-xs font-medium text-slate-700">
                        {formatCurrency(estCost)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuickRestock(item, 10)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                          >
                            +10
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuickRestock(item, suggested)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Restock +{suggested}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
