import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Package,
  Upload,
  X,
  SlidersHorizontal,
  Download,
  Wand2,
  FolderPlus,
  Tags,
  History,
  Check,
} from 'lucide-react';
import { useInventory } from '../../context/InventoryContext';
import { apiRequest } from '../../lib/api';
import { supabase } from '../../lib/supabase';
import { formatCurrency, getStockBadge } from '../../lib/format';

const EMPTY_PRODUCT = {
  sku: '',
  barcode: '',
  name: '',
  description: '',
  category_id: '',
  price: '',
  cost_price: '',
  tax_rate: '0',
  stock_quantity: '0',
  low_stock_threshold: '5',
  image_url: '',
  is_active: true,
};

export default function AdminInventoryPage() {
  const { products, categories, refreshInventory } = useInventory();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [filterTab, setFilterTab] = useState('all'); // 'all' | 'low' | 'out'
  const [sortBy, setSortBy] = useState('newest');
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  // Bulk Selection & Bulk Actions
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkDelta, setBulkDelta] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);

  // Category Manager Modal
  const [showCategoryManager, setShowCategoryManager] = useState(false);
  const [catNewName, setCatNewName] = useState('');
  const [editingCatId, setEditingCatId] = useState(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [catBusy, setCatBusy] = useState(false);

  // Product Add/Edit Modal
  const [editingProduct, setEditingProduct] = useState(null);
  const [form, setForm] = useState(EMPTY_PRODUCT);
  const [savingProduct, setSavingProduct] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Inline New Category inside Product Modal
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [creatingCategory, setCreatingCategory] = useState(false);

  // Custom Restock Modal
  const [restockTarget, setRestockTarget] = useState(null);
  const [restockDelta, setRestockDelta] = useState('');
  const [restockReason, setRestockReason] = useState('restock');
  const [restockNote, setRestockNote] = useState('');

  const inventoryStats = useMemo(() => {
    let totalUnits = 0;
    let retailValue = 0;
    let costValue = 0;
    let lowCount = 0;
    let outCount = 0;

    for (const p of products) {
      const qty = Number(p.stock_quantity) || 0;
      totalUnits += qty;
      retailValue += qty * (Number(p.price) || 0);
      costValue += qty * (Number(p.cost_price) || 0);
      if (qty === 0) outCount += 1;
      if (qty <= p.low_stock_threshold) lowCount += 1;
    }

    return {
      totalUnits,
      retailValue,
      costValue,
      potentialProfit: retailValue - costValue,
      lowCount,
      outCount,
    };
  }, [products]);

  const categoryCounts = useMemo(() => {
    const map = new Map();
    for (const p of products) {
      if (p.category_id) {
        map.set(p.category_id, (map.get(p.category_id) || 0) + 1);
      }
    }
    return map;
  }, [products]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = products.filter((p) => {
      const matchesCat = categoryFilter === 'all' || p.category_id === categoryFilter;
      const matchesTab =
        filterTab === 'all' ||
        (filterTab === 'low' && p.stock_quantity <= p.low_stock_threshold) ||
        (filterTab === 'out' && p.stock_quantity === 0);
      const matchesSearch =
        !term ||
        p.name.toLowerCase().includes(term) ||
        p.sku.toLowerCase().includes(term) ||
        (p.barcode || '').toLowerCase().includes(term);
      return matchesCat && matchesTab && matchesSearch;
    });

    if (sortBy === 'name_asc') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    if (sortBy === 'stock_asc') {
      return [...list].sort((a, b) => a.stock_quantity - b.stock_quantity);
    }
    if (sortBy === 'stock_desc') {
      return [...list].sort((a, b) => b.stock_quantity - a.stock_quantity);
    }
    if (sortBy === 'price_desc') {
      return [...list].sort((a, b) => Number(b.price) - Number(a.price));
    }
    return list;
  }, [products, search, categoryFilter, filterTab, sortBy]);

  const marginPreview = useMemo(() => {
    const price = Number(form.price) || 0;
    const cost = Number(form.cost_price) || 0;
    const profit = price - cost;
    const marginPct = price > 0 ? (profit / price) * 100 : 0;
    return { profit, marginPct: marginPct.toFixed(1) };
  }, [form.price, form.cost_price]);

  const toggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filtered.length && filtered.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((p) => p.id));
    }
  };

  const handleBulkRestock = async () => {
    const delta = parseInt(bulkDelta, 10);
    if (!delta || selectedIds.length === 0) return;
    setBulkBusy(true);
    setError('');
    try {
      await Promise.all(
        selectedIds.map((id) =>
          apiRequest('/inventory/adjust', {
            method: 'POST',
            body: JSON.stringify({
              product_id: id,
              change_amount: delta,
              reason: delta > 0 ? 'restock' : 'manual_adjustment',
              note: `Bulk stock adjustment (${delta > 0 ? `+${delta}` : delta})`,
            }),
          })
        )
      );
      setBulkDelta('');
      setSelectedIds([]);
      await refreshInventory();
    } catch (err) {
      setError(err.message);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkVisibility = async (isActive) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    setError('');
    try {
      await Promise.all(
        selectedIds.map((id) =>
          apiRequest(`/products/${id}`, {
            method: 'PUT',
            body: JSON.stringify({ is_active: isActive }),
          })
        )
      );
      setSelectedIds([]);
      await refreshInventory();
    } catch (err) {
      setError(err.message);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleQuickAdjust = async (product, delta) => {
    if (product.stock_quantity + delta < 0) return;
    setError('');
    setBusyId(product.id);
    try {
      await apiRequest('/inventory/adjust', {
        method: 'POST',
        body: JSON.stringify({
          product_id: product.id,
          change_amount: delta,
          reason: delta > 0 ? 'restock' : 'manual_adjustment',
          note: `Quick inline adjustment (${delta > 0 ? `+${delta}` : delta})`,
        }),
      });
      await refreshInventory();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleCustomRestock = async (e) => {
    e.preventDefault();
    if (!restockTarget) return;
    const delta = parseInt(restockDelta, 10);
    if (!delta) return;

    setError('');
    try {
      await apiRequest('/inventory/adjust', {
        method: 'POST',
        body: JSON.stringify({
          product_id: restockTarget.id,
          change_amount: delta,
          reason: restockReason,
          note: restockNote || null,
        }),
      });
      setRestockTarget(null);
      setRestockDelta('');
      setRestockNote('');
      await refreshInventory();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleActive = async (product) => {
    setError('');
    setBusyId(product.id);
    try {
      await apiRequest(`/products/${product.id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_active: !product.is_active }),
      });
      await refreshInventory();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  // Category Manager Handlers
  const handleAddCategoryManager = async (e) => {
    e.preventDefault();
    if (!catNewName.trim()) return;
    setCatBusy(true);
    setError('');
    try {
      await apiRequest('/products/categories', {
        method: 'POST',
        body: JSON.stringify({ name: catNewName.trim() }),
      });
      setCatNewName('');
      await refreshInventory();
    } catch (err) {
      setError(err.message);
    } finally {
      setCatBusy(false);
    }
  };

  const handleRenameCategory = async (id) => {
    if (!editingCatName.trim()) return;
    setCatBusy(true);
    setError('');
    try {
      await apiRequest(`/products/categories/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ name: editingCatName.trim() }),
      });
      setEditingCatId(null);
      setEditingCatName('');
      await refreshInventory();
    } catch (err) {
      setError(err.message);
    } finally {
      setCatBusy(false);
    }
  };

  const handleDeleteCategory = async (cat) => {
    if (
      !window.confirm(
        `Delete category "${cat.name}"? Products in this category will become Uncategorized.`
      )
    ) {
      return;
    }
    setCatBusy(true);
    setError('');
    try {
      await apiRequest(`/products/categories/${cat.id}`, { method: 'DELETE' });
      if (categoryFilter === cat.id) setCategoryFilter('all');
      await refreshInventory();
    } catch (err) {
      setError(err.message);
    } finally {
      setCatBusy(false);
    }
  };

  const openCreateModal = () => {
    setEditingProduct('new');
    setForm(EMPTY_PRODUCT);
    setShowNewCategory(false);
  };

  const openEditModal = (product) => {
    setEditingProduct(product);
    setShowNewCategory(false);
    setForm({
      sku: product.sku || '',
      barcode: product.barcode || '',
      name: product.name || '',
      description: product.description || '',
      category_id: product.category_id || '',
      price: String(product.price ?? ''),
      cost_price: String(product.cost_price ?? '0'),
      tax_rate: String(product.tax_rate ?? '0'),
      stock_quantity: String(product.stock_quantity ?? '0'),
      low_stock_threshold: String(product.low_stock_threshold ?? '5'),
      image_url: product.image_url || '',
      is_active: Boolean(product.is_active),
    });
  };

  const generateSku = () => {
    const prefix = (form.name || 'ITEM')
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 4)
      .toUpperCase()
      .padEnd(4, 'X');
    const rand = Math.floor(1000 + Math.random() * 9000);
    setForm((prev) => ({ ...prev, sku: `${prefix}-${rand}` }));
  };

  const generateBarcode = () => {
    const code = `890${Math.floor(1000000000 + Math.random() * 9000000000)}`;
    setForm((prev) => ({ ...prev, barcode: code }));
  };

  const handleCreateCategoryInline = async () => {
    if (!newCategoryName.trim()) return;
    setCreatingCategory(true);
    setError('');
    try {
      const res = await apiRequest('/products/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCategoryName.trim() }),
      });
      await refreshInventory();
      if (res.category?.id) {
        setForm((prev) => ({ ...prev, category_id: res.category.id }));
      }
      setNewCategoryName('');
      setShowNewCategory(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreatingCategory(false);
    }
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    setError('');
    try {
      const ext = file.name.split('.').pop();
      const filePath = `products/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from('product-images')
        .upload(filePath, file, { upsert: true });

      if (uploadErr) throw uploadErr;

      const { data } = supabase.storage.from('product-images').getPublicUrl(filePath);
      setForm((prev) => ({ ...prev, image_url: data.publicUrl }));
    } catch (err) {
      setError(`Image upload failed: ${err.message}`);
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setSavingProduct(true);
    setError('');
    try {
      const payload = {
        ...form,
        price: Number(form.price),
        cost_price: Number(form.cost_price) || 0,
        tax_rate: Number(form.tax_rate) || 0,
        low_stock_threshold: parseInt(form.low_stock_threshold, 10) || 5,
        category_id: form.category_id || null,
      };

      if (editingProduct === 'new') {
        payload.stock_quantity = parseInt(form.stock_quantity, 10) || 0;
        await apiRequest('/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest(`/products/${editingProduct.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }

      setEditingProduct(null);
      await refreshInventory();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (product) => {
    if (!window.confirm(`Delete "${product.name}"? This cannot be undone.`)) return;
    setError('');
    try {
      await apiRequest(`/products/${product.id}`, { method: 'DELETE' });
      await refreshInventory();
    } catch (err) {
      setError(err.message);
    }
  };

  const exportCsv = () => {
    const headers = ['SKU', 'Barcode', 'Name', 'Category', 'Price', 'Cost', 'Tax%', 'Stock', 'Threshold', 'Active'];
    const rows = filtered.map((p) => [
      p.sku,
      p.barcode || '',
      `"${(p.name || '').replace(/"/g, '""')}"`,
      `"${(p.categories?.name || '').replace(/"/g, '""')}"`,
      p.price,
      p.cost_price,
      p.tax_rate,
      p.stock_quantity,
      p.low_stock_threshold,
      p.is_active ? 'Yes' : 'No',
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inventory-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Inventory Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage products, categories, suppliers/restocks, and live stock across Storefront &amp; POS.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowCategoryManager(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Tags className="h-4 w-4" />
            Manage Categories ({categories.length})
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            Add Product
          </button>
        </div>
      </div>

      {/* Live Inventory Valuation Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs text-slate-500">Total Products</span>
          <p className="mt-1 text-xl font-bold text-slate-900">{products.length} SKUs</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs text-slate-500">Total Units</span>
          <p className="mt-1 text-xl font-bold text-slate-900">{inventoryStats.totalUnits}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs text-slate-500">Retail Value</span>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {formatCurrency(inventoryStats.retailValue)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs text-slate-500">Cost / Est. Profit</span>
          <p className="mt-1 text-lg font-bold text-slate-900">
            {formatCurrency(inventoryStats.costValue)}
          </p>
          <span className="text-[11px] font-medium text-emerald-700">
            +{formatCurrency(inventoryStats.potentialProfit)} margin
          </span>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-xs text-slate-500">Low / Out of Stock</span>
          <p className="mt-1 text-xl font-bold text-amber-600">
            {inventoryStats.lowCount}{' '}
            <span className="text-xs font-medium text-rose-600">
              ({inventoryStats.outCount} empty)
            </span>
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Search, Category, Sort & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by name, SKU, or barcode..."
              className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-700"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({categoryCounts.get(c.id) || 0})
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-700"
          >
            <option value="newest">Sort: Newest</option>
            <option value="name_asc">Sort: Name A–Z</option>
            <option value="stock_asc">Sort: Stock Low → High</option>
            <option value="stock_desc">Sort: Stock High → Low</option>
            <option value="price_desc">Sort: Price High → Low</option>
          </select>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setFilterTab('all')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              filterTab === 'all' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            All ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterTab('low')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              filterTab === 'low' ? 'bg-amber-600 text-white' : 'text-slate-600'
            }`}
          >
            Low ({inventoryStats.lowCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterTab('out')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              filterTab === 'out' ? 'bg-rose-600 text-white' : 'text-slate-600'
            }`}
          >
            Out ({inventoryStats.outCount})
          </button>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-900 bg-slate-900 px-4 py-3 text-xs text-white">
          <span className="font-semibold">
            {selectedIds.length} product{selectedIds.length > 1 ? 's' : ''} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="number"
              value={bulkDelta}
              onChange={(e) => setBulkDelta(e.target.value)}
              placeholder="+/- Qty"
              className="w-24 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-white placeholder:text-slate-400"
            />
            <button
              type="button"
              disabled={bulkBusy || !bulkDelta}
              onClick={handleBulkRestock}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              Apply Stock
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkVisibility(true)}
              className="rounded-lg border border-slate-700 px-3 py-1.5 font-semibold hover:bg-slate-800"
            >
              Activate
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkVisibility(false)}
              className="rounded-lg border border-slate-700 px-3 py-1.5 font-semibold hover:bg-slate-800"
            >
              Hide
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-2 py-1 text-slate-300 hover:text-white"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Product Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <th className="pl-4 pr-2 py-3 w-8">
                  <input
                    type="checkbox"
                    checked={
                      filtered.length > 0 && selectedIds.length === filtered.length
                    }
                    onChange={toggleSelectAll}
                    className="accent-slate-900"
                  />
                </th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3 text-right">Price / Cost</th>
                <th className="px-4 py-3">Stock Status</th>
                <th className="px-4 py-3">Quick Adjust</th>
                <th className="px-4 py-3 text-center">Storefront</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((product) => {
                const badge = getStockBadge(
                  product.stock_quantity,
                  product.low_stock_threshold
                );
                const isBusy = busyId === product.id;

                return (
                  <tr key={product.id} className="hover:bg-slate-50">
                    <td className="pl-4 pr-2 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(product.id)}
                        onChange={() => toggleSelect(product.id)}
                        className="accent-slate-900"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 shrink-0 rounded-lg bg-slate-100 overflow-hidden flex items-center justify-center">
                          {product.image_url ? (
                            <img
                              src={product.image_url}
                              alt={product.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Package className="h-4 w-4 text-slate-400" />
                          )}
                        </div>
                        <div>
                          <span className="font-semibold text-slate-900 block">
                            {product.name}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">
                            {product.sku}
                            {product.barcode ? ` • ${product.barcode}` : ''}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {product.categories?.name || '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="font-semibold text-slate-900 block">
                        {formatCurrency(product.price)}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Cost: {formatCurrency(product.cost_price)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900">
                          {product.stock_quantity}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={isBusy || product.stock_quantity <= 0}
                          onClick={() => handleQuickAdjust(product, -1)}
                          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleQuickAdjust(product, 1)}
                          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                        >
                          +1
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleQuickAdjust(product, 10)}
                          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-40"
                        >
                          +10
                        </button>
                        <button
                          type="button"
                          title="Custom restock / adjustment"
                          onClick={() => setRestockTarget(product)}
                          className="rounded-md border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100"
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleActive(product)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          product.is_active
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border border-slate-200'
                        }`}
                      >
                        {product.is_active ? 'Active' : 'Hidden'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          to={`/admin/inventory/logs?product_id=${product.id}`}
                          title="View Stock Audit History"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <History className="h-4 w-4" />
                        </Link>
                        <button
                          type="button"
                          title="Edit Product"
                          onClick={() => openEditModal(product)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="Delete Product"
                          onClick={() => handleDeleteProduct(product)}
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

      {/* Category Manager Modal */}
      {showCategoryManager && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">Manage Categories</h2>
              <button
                type="button"
                onClick={() => setShowCategoryManager(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAddCategoryManager} className="mt-4 flex gap-2">
              <input
                type="text"
                required
                value={catNewName}
                onChange={(e) => setCatNewName(e.target.value)}
                placeholder="New category name (e.g. Beverages)"
                className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
              <button
                type="submit"
                disabled={catBusy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                Create
              </button>
            </form>

            <div className="mt-4 max-h-72 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
              {categories.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  No categories created yet.
                </p>
              ) : (
                categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    {editingCatId === cat.id ? (
                      <div className="flex flex-1 items-center gap-2">
                        <input
                          type="text"
                          value={editingCatName}
                          onChange={(e) => setEditingCatName(e.target.value)}
                          className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1 text-sm"
                        />
                        <button
                          type="button"
                          disabled={catBusy}
                          onClick={() => handleRenameCategory(cat.id)}
                          className="rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCatId(null)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div>
                          <span className="font-semibold text-slate-900">{cat.name}</span>
                          <span className="ml-2 text-xs text-slate-400">
                            ({categoryCounts.get(cat.id) || 0} products)
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCatId(cat.id);
                              setEditingCatName(cat.name);
                            }}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={catBusy}
                            onClick={() => handleDeleteCategory(cat)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Product Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                {editingProduct === 'new'
                  ? 'Add New Product'
                  : `Edit ${editingProduct.name}`}
              </h2>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="mt-4 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Product Name *
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Wireless Mechanical Keyboard"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-medium text-slate-700">SKU *</label>
                    <button
                      type="button"
                      onClick={generateSku}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900"
                    >
                      <Wand2 className="h-3 w-3" /> Auto-SKU
                    </button>
                  </div>
                  <input
                    required
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-medium text-slate-700">
                      Barcode
                    </label>
                    <button
                      type="button"
                      onClick={generateBarcode}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900"
                    >
                      <Wand2 className="h-3 w-3" /> Generate
                    </button>
                  </div>
                  <input
                    value={form.barcode}
                    onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-medium text-slate-700">
                      Category
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowNewCategory((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900"
                    >
                      <FolderPlus className="h-3 w-3" /> New Category
                    </button>
                  </div>
                  <select
                    value={form.category_id}
                    onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">Uncategorized</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>

                  {showNewCategory && (
                    <div className="mt-2 flex gap-1.5">
                      <input
                        type="text"
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        placeholder="Category name..."
                        className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={creatingCategory}
                        onClick={handleCreateCategoryInline}
                        className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        {creatingCategory ? '...' : 'Add'}
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Low Stock Alert Threshold
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.low_stock_threshold}
                    onChange={(e) =>
                      setForm({ ...form, low_stock_threshold: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Selling Price *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Cost Price</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.cost_price}
                    onChange={(e) => setForm({ ...form, cost_price: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Tax (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.tax_rate}
                    onChange={(e) => setForm({ ...form, tax_rate: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {Number(form.price) > 0 && (
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs">
                  <span className="text-slate-600">Estimated Unit Profit:</span>
                  <span
                    className={`font-semibold ${
                      marginPreview.profit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {formatCurrency(marginPreview.profit)} ({marginPreview.marginPct}% margin)
                  </span>
                </div>
              )}

              {editingProduct === 'new' && (
                <div className="grid grid-cols-2 gap-3 items-center">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Initial Stock Quantity
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={form.stock_quantity}
                      onChange={(e) =>
                        setForm({ ...form, stock_quantity: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <label className="flex items-center gap-2 pt-5 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_active}
                      onChange={(e) =>
                        setForm({ ...form, is_active: e.target.checked })
                      }
                      className="accent-slate-900"
                    />
                    Visible on Online Storefront
                  </label>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Product Image URL or Upload
                </label>
                <div className="mt-1 flex items-center gap-2">
                  {form.image_url && (
                    <img
                      src={form.image_url}
                      alt="Preview"
                      className="h-10 w-10 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                  )}
                  <input
                    type="url"
                    value={form.image_url}
                    onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                    placeholder="https://..."
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingImage ? 'Uploading...' : 'Upload'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleImageUpload}
                    />
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {savingProduct ? 'Saving...' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom Restock Modal */}
      {restockTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Adjust Stock: {restockTarget.name}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Current stock:{' '}
              <span className="font-mono font-semibold">{restockTarget.stock_quantity}</span>
            </p>

            <form onSubmit={handleCustomRestock} className="mt-4 space-y-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Quantity Change (positive to add, negative to deduct)
                </label>
                <input
                  type="number"
                  required
                  value={restockDelta}
                  onChange={(e) => setRestockDelta(e.target.value)}
                  placeholder="e.g. 25 or -3"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Reason</label>
                <select
                  value={restockReason}
                  onChange={(e) => setRestockReason(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="restock">Restock (Supplier Delivery)</option>
                  <option value="manual_adjustment">
                    Manual Adjustment (Audit/Damage)
                  </option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Note</label>
                <input
                  type="text"
                  value={restockNote}
                  onChange={(e) => setRestockNote(e.target.value)}
                  placeholder="PO number or reason note"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setRestockTarget(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Apply Adjustment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
