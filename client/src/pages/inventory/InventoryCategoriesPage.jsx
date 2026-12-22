import { useMemo, useState } from 'react';
import { Plus, Edit2, Trash2, Check, X, Tags } from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import { apiRequest } from '../../lib/api';
import { formatCurrency } from '../../lib/format';

export default function InventoryCategoriesPage() {
  const { products, categories, refreshInventory } = useInventory();
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const categoryStats = useMemo(() => {
    const map = new Map();
    for (const p of products) {
      const key = p.category_id || 'uncategorized';
      const cur = map.get(key) || { count: 0, units: 0, retailValue: 0 };
      cur.count += 1;
      cur.units += Number(p.stock_quantity) || 0;
      cur.retailValue += (Number(p.stock_quantity) || 0) * (Number(p.price) || 0);
      map.set(key, cur);
    }
    return map;
  }, [products]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest('/products/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newName.trim() }),
      });
      setNewName('');
      await refreshInventory();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRename = async (id) => {
    if (!editingName.trim()) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/products/categories/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ name: editingName.trim() }),
      });
      setEditingId(null);
      setEditingName('');
      await refreshInventory();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (cat) => {
    if (
      !window.confirm(
        `Delete category "${cat.name}"? Products in it will become Uncategorized.`
      )
    ) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/products/categories/${cat.id}`, { method: 'DELETE' });
      await refreshInventory();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Product Categories
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Create, rename, and organize product categories across Storefront and POS.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <Tags className="h-5 w-5 text-slate-400 hidden sm:block" />
        <input
          type="text"
          required
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Enter new category name (e.g. Beverages, Electronics)..."
          className="flex-1 min-w-[220px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-slate-900 focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Add Category
        </button>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <th className="px-4 py-3">Category Name</th>
              <th className="px-4 py-3">Slug</th>
              <th className="px-4 py-3 text-right">SKUs</th>
              <th className="px-4 py-3 text-right">Total Units</th>
              <th className="px-4 py-3 text-right">Retail Stock Value</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {categories.map((cat) => {
              const stat = categoryStats.get(cat.id) || {
                count: 0,
                units: 0,
                retailValue: 0,
              };
              return (
                <tr key={cat.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    {editingId === cat.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          className="rounded-lg border border-slate-300 px-2.5 py-1 text-sm"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRename(cat.id)}
                          className="rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      cat.name
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-400">
                    {cat.slug}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-slate-700">
                    {stat.count}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-slate-700">
                    {stat.units}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-900">
                    {formatCurrency(stat.retailValue)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(cat.id);
                          setEditingName(cat.name);
                        }}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDelete(cat)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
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
  );
}
