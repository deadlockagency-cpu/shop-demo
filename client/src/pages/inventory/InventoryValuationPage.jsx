import { useMemo } from 'react';
import { useInventory } from '../../context/InventoryContext';
import { formatCurrency } from '../../lib/format';

export default function InventoryValuationPage() {
  const { products, categories } = useInventory();

  const { rows, totals } = useMemo(() => {
    const catMap = new Map(categories.map((c) => [c.id, c.name]));
    const grouped = new Map();

    let totalSkus = 0;
    let totalUnits = 0;
    let totalCost = 0;
    let totalRetail = 0;

    for (const p of products) {
      const catId = p.category_id || 'uncategorized';
      const catName = catMap.get(catId) || 'Uncategorized';
      const entry = grouped.get(catId) || {
        id: catId,
        name: catName,
        skus: 0,
        units: 0,
        costValue: 0,
        retailValue: 0,
      };

      const qty = Number(p.stock_quantity) || 0;
      const cost = qty * (Number(p.cost_price) || 0);
      const retail = qty * (Number(p.price) || 0);

      entry.skus += 1;
      entry.units += qty;
      entry.costValue += cost;
      entry.retailValue += retail;
      grouped.set(catId, entry);

      totalSkus += 1;
      totalUnits += qty;
      totalCost += cost;
      totalRetail += retail;
    }

    const list = [...grouped.values()].sort((a, b) => b.retailValue - a.retailValue);
    return {
      rows: list,
      totals: {
        skus: totalSkus,
        units: totalUnits,
        cost: totalCost,
        retail: totalRetail,
        profit: totalRetail - totalCost,
      },
    };
  }, [products, categories]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Stock Valuation Report
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Live cost value, retail value, and projected gross margin by category.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs text-slate-500">Total Units</span>
          <p className="mt-1 text-2xl font-bold text-slate-900">{totals.units}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs text-slate-500">Total Cost Value</span>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {formatCurrency(totals.cost)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs text-slate-500">Total Retail Value</span>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {formatCurrency(totals.retail)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs text-slate-500">Projected Gross Profit</span>
          <p className="mt-1 text-2xl font-bold text-emerald-600">
            {formatCurrency(totals.profit)}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3 text-right">SKUs</th>
              <th className="px-4 py-3 text-right">Units</th>
              <th className="px-4 py-3 text-right">Cost Value</th>
              <th className="px-4 py-3 text-right">Retail Value</th>
              <th className="px-4 py-3 text-right">Est. Profit</th>
              <th className="px-4 py-3 text-right">Margin</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => {
              const profit = row.retailValue - row.costValue;
              const margin =
                row.retailValue > 0 ? ((profit / row.retailValue) * 100).toFixed(1) : '0.0';
              return (
                <tr key={row.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-900">{row.name}</td>
                  <td className="px-4 py-3 text-right text-slate-700">{row.skus}</td>
                  <td className="px-4 py-3 text-right text-slate-700">{row.units}</td>
                  <td className="px-4 py-3 text-right text-slate-700">
                    {formatCurrency(row.costValue)}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-900">
                    {formatCurrency(row.retailValue)}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                    {formatCurrency(profit)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-600">
                    {margin}%
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
