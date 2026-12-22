import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Barcode,
  CreditCard,
  History,
  Minus,
  Plus,
  Printer,
  Search,
  Trash2,
  User,
  Banknote,
  Smartphone,
  PauseCircle,
  PlayCircle,
  Zap,
  Volume2,
  VolumeX,
  CheckCircle2,
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { apiRequest } from '../lib/api';
import { formatCurrency, formatDateTime, getStockBadge } from '../lib/format';
import InvoiceModal from '../components/InvoiceModal';

const HELD_BILLS_KEY = 'omnishop_pos_held_bills_v1';

function playBeep(freq = 880, duration = 0.06) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch {
    // Ignore audio errors
  }
}

export default function PosTerminalPage() {
  const { products, categories } = useInventory();
  const searchInputRef = useRef(null);

  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [billItems, setBillItems] = useState([]);
  const [walkinName, setWalkinName] = useState('');
  const [walkinPhone, setWalkinPhone] = useState('');
  const [discountType, setDiscountType] = useState('flat'); // 'flat' | 'percent'
  const [discountValue, setDiscountValue] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [cashTendered, setCashTendered] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [lastCompleted, setLastCompleted] = useState(null);

  const [heldBills, setHeldBills] = useState(() => {
    try {
      const saved = localStorage.getItem(HELD_BILLS_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [showHeld, setShowHeld] = useState(false);

  const [activeInvoice, setActiveInvoice] = useState(null);
  const [showRecent, setShowRecent] = useState(false);
  const [recentBills, setRecentBills] = useState([]);
  const [loadingRecent, setLoadingRecent] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(HELD_BILLS_KEY, JSON.stringify(heldBills));
    } catch {
      // Ignore storage errors
    }
  }, [heldBills]);

  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const billQtyMap = useMemo(
    () => new Map(billItems.map((i) => [i.product_id, i.quantity])),
    [billItems]
  );

  // Support "3*ELEC-1001" quantity multiplier in search/barcode input
  const parsedQuery = useMemo(() => {
    const raw = query.trim();
    const match = raw.match(/^(\d+)\*(.+)$/);
    if (match) {
      return { qty: Math.max(1, parseInt(match[1], 10)), term: match[2].trim().toLowerCase() };
    }
    return { qty: 1, term: raw.toLowerCase() };
  }, [query]);

  const filteredProducts = useMemo(() => {
    const { term } = parsedQuery;
    return products.filter((p) => {
      const matchesCat =
        selectedCategory === 'all' || p.category_id === selectedCategory;
      const matchesSearch =
        !term ||
        p.name.toLowerCase().includes(term) ||
        p.sku.toLowerCase().includes(term) ||
        (p.barcode || '').toLowerCase().includes(term);
      return matchesCat && matchesSearch;
    });
  }, [products, parsedQuery, selectedCategory]);

  const addProductToBill = useCallback(
    (product, addQty = 1) => {
      setError('');
      if (!product || product.stock_quantity <= 0) {
        if (soundEnabled) playBeep(240, 0.12);
        setError(`"${product?.name || 'Item'}" is out of stock.`);
        return;
      }

      let blocked = false;
      setBillItems((prev) => {
        const existing = prev.find((i) => i.product_id === product.id);
        if (existing) {
          if (existing.quantity + addQty > product.stock_quantity) {
            blocked = true;
            setError(
              `Cannot exceed available stock (${product.stock_quantity}) for ${product.name}`
            );
            return prev;
          }
          return prev.map((i) =>
            i.product_id === product.id
              ? { ...i, quantity: i.quantity + addQty }
              : i
          );
        }
        if (addQty > product.stock_quantity) {
          blocked = true;
          setError(
            `Only ${product.stock_quantity} units available for ${product.name}`
          );
          return prev;
        }
        return [
          ...prev,
          {
            product_id: product.id,
            name: product.name,
            sku: product.sku,
            price: Number(product.price),
            tax_rate: Number(product.tax_rate || 0),
            quantity: addQty,
          },
        ];
      });

      if (soundEnabled) {
        if (blocked) playBeep(240, 0.12);
        else playBeep(920, 0.05);
      }
    },
    [soundEnabled]
  );

  const handleBarcodeEnter = (e) => {
    if (e.key === 'Escape') {
      setQuery('');
      return;
    }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const { qty, term } = parsedQuery;
    if (!term) return;

    const exact = products.find(
      (p) =>
        (p.barcode && p.barcode.toLowerCase() === term) ||
        p.sku.toLowerCase() === term
    );
    const target = exact || filteredProducts[0];
    if (target) {
      addProductToBill(target, qty);
      setQuery('');
    } else {
      if (soundEnabled) playBeep(240, 0.12);
      setError(`No product matching "${term}"`);
    }
  };

  const updateItemQty = (productId, nextQty) => {
    setError('');
    const live = productMap.get(productId);
    const maxStock = live ? live.stock_quantity : Infinity;

    if (nextQty <= 0) {
      setBillItems((prev) => prev.filter((i) => i.product_id !== productId));
      return;
    }
    if (nextQty > maxStock) {
      setError(`Only ${maxStock} units available in stock.`);
      return;
    }
    setBillItems((prev) =>
      prev.map((i) => (i.product_id === productId ? { ...i, quantity: nextQty } : i))
    );
  };

  const totals = useMemo(() => {
    let subtotal = 0;
    let taxTotal = 0;
    let totalUnits = 0;

    for (const item of billItems) {
      const live = productMap.get(item.product_id);
      const unitPrice = live ? Number(live.price) : item.price;
      const taxRate = live ? Number(live.tax_rate || 0) : item.tax_rate;
      const lineSub = unitPrice * item.quantity;
      const lineTax = lineSub * (taxRate / 100);
      subtotal += lineSub;
      taxTotal += lineTax;
      totalUnits += item.quantity;
    }

    const rawDisc = Math.max(0, Number(discountValue) || 0);
    const preDiscountTotal = subtotal + taxTotal;
    const discountAmount =
      discountType === 'percent'
        ? Math.min(preDiscountTotal, (preDiscountTotal * Math.min(rawDisc, 100)) / 100)
        : Math.min(preDiscountTotal, rawDisc);

    return {
      subtotal: Number(subtotal.toFixed(2)),
      taxTotal: Number(taxTotal.toFixed(2)),
      discountAmount: Number(discountAmount.toFixed(2)),
      grandTotal: Number(Math.max(0, preDiscountTotal - discountAmount).toFixed(2)),
      totalUnits,
    };
  }, [billItems, productMap, discountType, discountValue]);

  const changeDue = useMemo(() => {
    const tendered = Number(cashTendered);
    if (!cashTendered || Number.isNaN(tendered)) return 0;
    return Number((tendered - totals.grandTotal).toFixed(2));
  }, [cashTendered, totals.grandTotal]);

  const handleHoldBill = useCallback(() => {
    if (billItems.length === 0) return;
    const held = {
      id: Date.now().toString(),
      createdAt: new Date().toISOString(),
      walkinName,
      walkinPhone,
      discountType,
      discountValue,
      items: billItems,
      total: totals.grandTotal,
    };
    setHeldBills((prev) => [held, ...prev]);
    setBillItems([]);
    setWalkinName('');
    setWalkinPhone('');
    setDiscountValue('');
    setCashTendered('');
    setError('');
  }, [billItems, walkinName, walkinPhone, discountType, discountValue, totals.grandTotal]);

  const handleResumeHeldBill = (held) => {
    setBillItems(held.items || []);
    setWalkinName(held.walkinName || '');
    setWalkinPhone(held.walkinPhone || '');
    setDiscountType(held.discountType || 'flat');
    setDiscountValue(held.discountValue || '');
    setHeldBills((prev) => prev.filter((b) => b.id !== held.id));
    setShowHeld(false);
    setShowRecent(false);
    searchInputRef.current?.focus();
  };

  const handleCheckout = useCallback(
    async ({ openPrintModal = true } = {}) => {
      if (billItems.length === 0 || submitting) return;
      setError('');
      setSubmitting(true);
      try {
        const result = await apiRequest('/orders/pos', {
          method: 'POST',
          body: JSON.stringify({
            walkin_customer_name: walkinName.trim() || null,
            walkin_customer_phone: walkinPhone.trim() || null,
            payment_method: paymentMethod,
            discount_amount: totals.discountAmount,
            items: billItems.map((i) => ({
              product_id: i.product_id,
              quantity: i.quantity,
            })),
          }),
        });

        if (soundEnabled) playBeep(1046, 0.09);
        setBillItems([]);
        setWalkinName('');
        setWalkinPhone('');
        setDiscountValue('');
        setCashTendered('');
        setLastCompleted(result);

        if (openPrintModal) {
          setActiveInvoice({ order: result.order, items: result.items });
        }
        searchInputRef.current?.focus();
      } catch (err) {
        if (soundEnabled) playBeep(220, 0.14);
        setError(err.message || 'Failed to complete POS sale');
      } finally {
        setSubmitting(false);
      }
    },
    [billItems, submitting, walkinName, walkinPhone, paymentMethod, totals.discountAmount, soundEnabled]
  );

  // Global keyboard shortcuts for fast billing
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F4') {
        e.preventDefault();
        handleHoldBill();
      } else if (e.key === 'F8' || (e.ctrlKey && e.key === 'Enter')) {
        e.preventDefault();
        handleCheckout({ openPrintModal: true });
      } else if (e.key === 'Escape' && activeInvoice) {
        setActiveInvoice(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleHoldBill, handleCheckout, activeInvoice]);

  const fetchRecentBills = async () => {
    setLoadingRecent(true);
    try {
      const res = await apiRequest('/orders?channel=offline_pos&limit=25');
      setRecentBills(res.orders || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingRecent(false);
    }
  };

  useEffect(() => {
    if (showRecent) {
      fetchRecentBills();
    }
  }, [showRecent]);

  return (
    <div className="no-print mx-auto max-w-[1600px] px-4 py-4 sm:px-6">
      {/* Top Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            POS &amp; Fast Billing Terminal
          </h1>
          <p className="text-xs text-slate-500">
            Type <span className="font-mono font-semibold text-slate-700">3*SKU</span> for bulk qty •{' '}
            <kbd className="rounded border border-slate-300 bg-slate-100 px-1 font-mono text-[10px]">F2</kbd> Search •{' '}
            <kbd className="rounded border border-slate-300 bg-slate-100 px-1 font-mono text-[10px]">F4</kbd> Hold •{' '}
            <kbd className="rounded border border-slate-300 bg-slate-100 px-1 font-mono text-[10px]">F8</kbd> Checkout
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            title={soundEnabled ? 'Mute scan beep' : 'Enable scan beep'}
            onClick={() => setSoundEnabled((s) => !s)}
            className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              setShowHeld((v) => !v);
              setShowRecent(false);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <PauseCircle className="h-4 w-4 text-amber-600" />
            Held ({heldBills.length})
          </button>

          <button
            type="button"
            onClick={() => {
              setShowRecent((v) => !v);
              setShowHeld(false);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <History className="h-4 w-4" />
            {showRecent ? 'Back to Billing' : 'Recent Bills'}
          </button>
        </div>
      </div>

      {/* Quick Sale Success Banner */}
      {lastCompleted && !activeInvoice && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Completed{' '}
            <span className="font-mono font-bold">{lastCompleted.order.order_number}</span>{' '}
            ({formatCurrency(lastCompleted.order.total_amount)})
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setActiveInvoice({
                  order: lastCompleted.order,
                  items: lastCompleted.items,
                })
              }
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1 font-semibold text-white hover:bg-emerald-800"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Receipt
            </button>
            <button
              type="button"
              onClick={() => setLastCompleted(null)}
              className="text-emerald-700 hover:underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {showHeld ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">Parked / Held Bills</h2>
            <button
              type="button"
              onClick={() => setShowHeld(false)}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              Back to Terminal
            </button>
          </div>
          {heldBills.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              No bills are currently on hold.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {heldBills.map((held) => (
                <div
                  key={held.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex justify-between text-xs text-slate-500">
                      <span>{formatDateTime(held.createdAt)}</span>
                      <span className="font-bold text-slate-900">
                        {formatCurrency(held.total)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {held.walkinName || 'Walk-in Customer'}
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      {held.items.map((i) => `${i.name} × ${i.quantity}`).join(', ')}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() =>
                        setHeldBills((prev) => prev.filter((b) => b.id !== held.id))
                      }
                      className="text-xs font-medium text-rose-600 hover:underline"
                    >
                      Discard
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResumeHeldBill(held)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <PlayCircle className="h-3.5 w-3.5" />
                      Resume Bill
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : showRecent ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            Recent POS Invoices
          </h2>
          {loadingRecent ? (
            <p className="text-sm text-slate-500">Loading recent bills...</p>
          ) : recentBills.length === 0 ? (
            <p className="text-sm text-slate-500">No offline POS bills recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2.5 pr-4">Bill #</th>
                    <th className="py-2.5 pr-4">Date</th>
                    <th className="py-2.5 pr-4">Customer</th>
                    <th className="py-2.5 pr-4">Payment</th>
                    <th className="py-2.5 pr-4 text-right">Total</th>
                    <th className="py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentBills.map((bill) => (
                    <tr key={bill.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 font-mono font-semibold text-slate-900">
                        {bill.order_number}
                      </td>
                      <td className="py-3 pr-4 text-slate-600">
                        {formatDateTime(bill.created_at)}
                      </td>
                      <td className="py-3 pr-4 text-slate-700">
                        {bill.walkin_customer_name || 'Walk-in'}
                      </td>
                      <td className="py-3 pr-4 uppercase text-xs font-medium text-slate-600">
                        {bill.payment_method}
                      </td>
                      <td className="py-3 pr-4 text-right font-semibold text-slate-900">
                        {formatCurrency(bill.total_amount)}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setActiveInvoice({ order: bill, items: bill.order_items })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Reprint
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Product Lookup & Grid */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
              <div className="relative">
                <Barcode className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={handleBarcodeEnter}
                  placeholder="Scan barcode, enter SKU, or type 3*SKU to add multiple (Press Enter)..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-10 py-2.5 text-sm focus:border-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-900"
                />
                <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium ${
                    selectedCategory === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  All Items ({products.length})
                </button>
                {categories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCategory(c.id)}
                    className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium ${
                      selectedCategory === c.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
              {filteredProducts.map((product) => {
                const badge = getStockBadge(
                  product.stock_quantity,
                  product.low_stock_threshold
                );
                const inBill = billQtyMap.get(product.id) || 0;
                const disabled = product.stock_quantity <= 0;
                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => addProductToBill(product, 1)}
                    className={`relative flex flex-col text-left rounded-xl border p-3.5 transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${
                      inBill > 0
                        ? 'border-slate-900 bg-slate-50/70 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-slate-400 hover:shadow-sm'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="font-mono text-[11px] text-slate-400 truncate">
                        {product.sku}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${badge.className}`}
                      >
                        {product.stock_quantity} left
                      </span>
                    </div>
                    <h3 className="mt-2 text-sm font-semibold text-slate-900 line-clamp-2">
                      {product.name}
                    </h3>
                    <div className="mt-auto pt-3 flex items-center justify-between w-full">
                      <span className="text-base font-bold text-slate-900">
                        {formatCurrency(product.price)}
                      </span>
                      {inBill > 0 ? (
                        <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
                          {inBill} in bill
                        </span>
                      ) : (
                        Number(product.tax_rate) > 0 && (
                          <span className="text-[10px] text-slate-400">
                            +{product.tax_rate}% tax
                          </span>
                        )
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Active Bill */}
          <div className="lg:col-span-5 xl:col-span-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sticky top-20">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Current Bill</h2>
                {billItems.length > 0 && (
                  <span className="text-[11px] text-slate-400">
                    {totals.totalUnits} unit{totals.totalUnits !== 1 ? 's' : ''} •{' '}
                    {billItems.length} line{billItems.length !== 1 ? 's' : ''}
                  </span>
                )}
              </div>
              {billItems.length > 0 && (
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleHoldBill}
                    className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:underline"
                  >
                    <PauseCircle className="h-3.5 w-3.5" />
                    Hold
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillItems([])}
                    className="text-xs font-medium text-rose-600 hover:underline"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            {error && (
              <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            )}

            {/* Walk-in Customer */}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="relative">
                <User className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={walkinName}
                  onChange={(e) => setWalkinName(e.target.value)}
                  placeholder="Customer name (opt)"
                  className="w-full rounded-lg border border-slate-200 pl-8 pr-2.5 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
                />
              </div>
              <input
                type="tel"
                value={walkinPhone}
                onChange={(e) => setWalkinPhone(e.target.value)}
                placeholder="Phone (opt)"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
              />
            </div>

            {/* Bill Items with Direct Numeric Qty Input */}
            <div className="mt-4 max-h-56 overflow-y-auto divide-y divide-slate-100">
              {billItems.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">
                  No items added yet. Click a product or scan a barcode.
                </p>
              ) : (
                billItems.map((item) => (
                  <div key={item.product_id} className="py-2.5 flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatCurrency(item.price)} each
                      </p>
                    </div>
                    <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50">
                      <button
                        type="button"
                        onClick={() => updateItemQty(item.product_id, item.quantity - 1)}
                        className="p-1.5 text-slate-600 hover:text-slate-900"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <input
                        type="number"
                        min="1"
                        value={item.quantity}
                        onChange={(e) =>
                          updateItemQty(
                            item.product_id,
                            Math.max(1, parseInt(e.target.value, 10) || 1)
                          )
                        }
                        className="w-9 bg-transparent text-center text-xs font-semibold focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => updateItemQty(item.product_id, item.quantity + 1)}
                        className="p-1.5 text-slate-600 hover:text-slate-900"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <span className="w-16 text-right text-xs font-semibold text-slate-900">
                      {formatCurrency(item.price * item.quantity)}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateItemQty(item.product_id, 0)}
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Discount Control + Quick % Presets */}
            <div className="mt-4 border-t border-slate-100 pt-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">Discount</span>
                <div className="flex items-center gap-1.5">
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs"
                  >
                    <option value="flat">₹ Flat</option>
                    <option value="percent">% Off</option>
                  </select>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    placeholder="0"
                    className="w-20 rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-right focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-1.5">
                {[0, 5, 10, 15].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => {
                      setDiscountType('percent');
                      setDiscountValue(pct === 0 ? '' : String(pct));
                    }}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    {pct === 0 ? 'No Disc' : `${pct}%`}
                  </button>
                ))}
              </div>
            </div>

            {/* Totals */}
            <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatCurrency(totals.subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Tax</span>
                <span>{formatCurrency(totals.taxTotal)}</span>
              </div>
              {totals.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span>-{formatCurrency(totals.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                <span>Payable</span>
                <span>{formatCurrency(totals.grandTotal)}</span>
              </div>
            </div>

            {/* Payment Method */}
            <div className="mt-4 grid grid-cols-3 gap-2">
              {[
                { id: 'cash', label: 'Cash', icon: Banknote },
                { id: 'upi', label: 'UPI', icon: Smartphone },
                { id: 'card', label: 'Card', icon: CreditCard },
              ].map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPaymentMethod(id)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition-colors ${
                    paymentMethod === id
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>

            {/* Cash Tendered & Change Due */}
            {paymentMethod === 'cash' && billItems.length > 0 && (
              <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-600">Cash Tendered</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={cashTendered}
                    onChange={(e) => setCashTendered(e.target.value)}
                    placeholder={totals.grandTotal.toFixed(2)}
                    className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-right font-mono text-xs"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCashTendered(String(totals.grandTotal))}
                    className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Exact
                  </button>
                  {[100, 200, 500, 2000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setCashTendered(String(amt))}
                      className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      ₹{amt}
                    </button>
                  ))}
                </div>
                {cashTendered !== '' && (
                  <div className="flex justify-between border-t border-slate-200 pt-1.5 font-semibold">
                    <span className="text-slate-600">Change Due</span>
                    <span className={changeDue >= 0 ? 'text-emerald-700' : 'text-rose-600'}>
                      {formatCurrency(changeDue)}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Fast Checkout Actions */}
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                disabled={billItems.length === 0 || submitting}
                onClick={() => handleCheckout({ openPrintModal: true })}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
              >
                <Printer className="h-4 w-4" />
                {submitting ? 'Processing...' : 'Complete & Print'}
              </button>
              <button
                type="button"
                title="Instant checkout without opening print popup"
                disabled={billItems.length === 0 || submitting}
                onClick={() => handleCheckout({ openPrintModal: false })}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-emerald-600 bg-white px-3.5 py-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400"
              >
                <Zap className="h-4 w-4" />
                Quick
              </button>
            </div>
          </div>
        </div>
      )}

      {activeInvoice && (
        <InvoiceModal
          order={activeInvoice.order}
          items={activeInvoice.items}
          defaultMode="thermal"
          onClose={() => setActiveInvoice(null)}
        />
      )}
    </div>
  );
}
