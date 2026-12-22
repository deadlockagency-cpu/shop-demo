import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  ShoppingCart,
  Package,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ShieldCheck,
  Truck,
  CheckCircle2,
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { useCart } from '../context/CartContext';
import { formatCurrency, getStockBadge } from '../lib/format';

export default function StorefrontPage() {
  const { products, categories, loading } = useInventory();
  const { items: cartItems, addToCart } = useCart();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [heroIndex, setHeroIndex] = useState(0);

  const activeProducts = useMemo(
    () => products.filter((p) => p.is_active !== false),
    [products]
  );

  const featuredSlides = useMemo(() => {
    const inStock = activeProducts.filter((p) => p.stock_quantity > 0);
    return (inStock.length > 0 ? inStock : activeProducts).slice(0, 5);
  }, [activeProducts]);

  const marqueeProducts = useMemo(() => {
    const base = activeProducts.slice(0, 10);
    if (base.length === 0) return [];
    return [...base, ...base];
  }, [activeProducts]);

  useEffect(() => {
    if (featuredSlides.length <= 1) return;
    const timer = setInterval(() => {
      setHeroIndex((idx) => (idx + 1) % featuredSlides.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [featuredSlides.length]);

  const cartQtyMap = useMemo(
    () => new Map(cartItems.map((i) => [i.product_id, i.quantity])),
    [cartItems]
  );

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();

    const matched = activeProducts.filter((p) => {
      const matchesCat =
        selectedCategory === 'all' || p.category_id === selectedCategory;
      const matchesSearch =
        !term ||
        p.name.toLowerCase().includes(term) ||
        p.sku.toLowerCase().includes(term) ||
        (p.description || '').toLowerCase().includes(term);
      return matchesCat && matchesSearch;
    });

    if (sortBy === 'price_asc') {
      return [...matched].sort((a, b) => Number(a.price) - Number(b.price));
    }
    if (sortBy === 'price_desc') {
      return [...matched].sort((a, b) => Number(b.price) - Number(a.price));
    }
    return matched;
  }, [activeProducts, search, selectedCategory, sortBy]);

  const currentSlide = featuredSlides[heroIndex % Math.max(1, featuredSlides.length)];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-10">
      {/* Hero Section with Live Product Spotlight Carousel */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 shadow-sm overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1 text-xs font-semibold text-slate-700">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              <span>Real-Time In-Store &amp; Online Inventory</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-[1.15]">
              Everyday Essentials, Synced Live From Our Shelves.
            </h1>

            <p className="text-sm sm:text-base text-slate-600 max-w-xl leading-relaxed">
              Browse {activeProducts.length} curated products across {categories.length}{' '}
              categories. Every order reserves stock instantly with transparent pricing and
              fast fulfillment.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#catalog"
                className="inline-flex items-center justify-center rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 transition-colors"
              >
                Explore Catalog
              </a>
              <Link
                to="/cart"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ShoppingCart className="h-4 w-4" />
                Cart ({cartItems.reduce((acc, i) => acc + i.quantity, 0)})
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-100 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>Genuine Products</span>
              </div>
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-slate-700 shrink-0" />
                <span>24h Confirmation</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-slate-700 shrink-0" />
                <span>Secure Razorpay</span>
              </div>
            </div>
          </div>

          {/* Interactive Featured Spotlight Card */}
          <div className="lg:col-span-5">
            {currentSlide ? (
              <div className="relative rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Featured Spotlight
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setHeroIndex(
                          (idx) =>
                            (idx - 1 + featuredSlides.length) % featuredSlides.length
                        )
                      }
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setHeroIndex((idx) => (idx + 1) % featuredSlides.length)
                      }
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <Link
                  to={`/product/${currentSlide.id}`}
                  className="block aspect-[16/10] w-full overflow-hidden rounded-xl bg-white border border-slate-200"
                >
                  {currentSlide.image_url ? (
                    <img
                      src={currentSlide.image_url}
                      alt={currentSlide.name}
                      className="h-full w-full object-cover transition-transform duration-500 hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-300">
                      <Package className="h-12 w-12" />
                    </div>
                  )}
                </Link>

                <div className="mt-4 flex items-end justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[11px] font-medium text-slate-500">
                      {currentSlide.categories?.name || 'Featured'}
                    </span>
                    <Link
                      to={`/product/${currentSlide.id}`}
                      className="block text-base font-bold text-slate-900 hover:underline truncate"
                    >
                      {currentSlide.name}
                    </Link>
                    <span className="text-lg font-bold text-slate-900">
                      {formatCurrency(currentSlide.price)}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={currentSlide.stock_quantity <= 0}
                    onClick={() => addToCart(currentSlide, 1)}
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>

                <div className="mt-3 flex justify-center gap-1.5">
                  {featuredSlides.map((s, i) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setHeroIndex(i)}
                      className={`h-1.5 rounded-full transition-all ${
                        i === heroIndex ? 'w-6 bg-slate-900' : 'w-1.5 bg-slate-300'
                      }`}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div className="h-72 animate-pulse rounded-2xl bg-slate-100" />
            )}
          </div>
        </div>
      </section>

      {/* Moving Cards Marquee Strip */}
      {marqueeProducts.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
              Quick Browse • Live Shelf Highlights
            </h2>
            <span className="text-xs text-slate-400">Hover to pause • Click to inspect</span>
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white py-4">
            <div className="animate-marquee gap-4 px-4">
              {marqueeProducts.map((p, idx) => {
                const badge = getStockBadge(p.stock_quantity, p.low_stock_threshold);
                return (
                  <Link
                    key={`${p.id}-${idx}`}
                    to={`/product/${p.id}`}
                    className="w-56 shrink-0 rounded-xl border border-slate-200 bg-slate-50/70 p-3 transition-all hover:border-slate-400 hover:bg-white hover:shadow-sm"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-white border border-slate-200 flex items-center justify-center">
                        {p.image_url ? (
                          <img
                            src={p.image_url}
                            alt={p.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Package className="h-5 w-5 text-slate-300" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {p.name}
                        </p>
                        <p className="text-xs font-bold text-slate-900 mt-0.5">
                          {formatCurrency(p.price)}
                        </p>
                        <span
                          className={`mt-1 inline-block rounded-full border px-2 py-0.2 text-[10px] font-medium ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Main Catalog Section */}
      <section id="catalog" className="space-y-5">
        {/* Category Quick Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
              selectedCategory === 'all'
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                selectedCategory === cat.id
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Search & Sort Toolbar */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products by name or SKU..."
              className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 self-start sm:self-auto">
            <ArrowUpDown className="h-4 w-4 text-slate-400" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="bg-transparent focus:outline-none"
            >
              <option value="newest">Newest</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>
        </div>

        {/* Product Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {[...Array(8)].map((_, i) => (
              <div
                key={i}
                className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white p-4"
              >
                <div className="h-44 rounded-xl bg-slate-100" />
                <div className="mt-4 h-4 w-2/3 rounded bg-slate-100" />
                <div className="mt-2 h-4 w-1/3 rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center">
            <Package className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-base font-semibold text-slate-900">
              No products found
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Try adjusting your search or category filter.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {filteredProducts.map((product) => {
              const badge = getStockBadge(
                product.stock_quantity,
                product.low_stock_threshold
              );
              const inCartQty = cartQtyMap.get(product.id) || 0;
              const maxReached =
                product.stock_quantity <= 0 || inCartQty >= product.stock_quantity;

              return (
                <div
                  key={product.id}
                  className="group flex flex-col rounded-2xl border border-slate-200 bg-white overflow-hidden transition-shadow hover:shadow-md"
                >
                  <Link
                    to={`/product/${product.id}`}
                    className="relative aspect-[4/3] bg-slate-100 overflow-hidden"
                  >
                    {product.image_url ? (
                      <img
                        src={product.image_url}
                        alt={product.name}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-slate-300">
                        <Package className="h-12 w-12" />
                      </div>
                    )}
                    <span
                      className={`absolute top-3 left-3 inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </Link>

                  <div className="flex flex-1 flex-col p-4">
                    <Link
                      to={`/product/${product.id}`}
                      className="text-sm font-semibold text-slate-900 hover:underline line-clamp-2"
                    >
                      {product.name}
                    </Link>
                    <p className="mt-1 font-mono text-[11px] text-slate-400">
                      SKU: {product.sku}
                    </p>
                    {product.categories?.name && (
                      <p className="mt-1 text-xs text-slate-500">
                        {product.categories.name}
                      </p>
                    )}

                    <div className="mt-auto pt-4 flex items-center justify-between gap-3">
                      <div>
                        <span className="text-base font-bold text-slate-900">
                          {formatCurrency(product.price)}
                        </span>
                        {Number(product.tax_rate) > 0 && (
                          <span className="block text-[11px] text-slate-400">
                            +{product.tax_rate}% tax
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={maxReached}
                        onClick={() => addToCart(product, 1)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                      >
                        <ShoppingCart className="h-3.5 w-3.5" />
                        {product.stock_quantity <= 0
                          ? 'Sold Out'
                          : inCartQty >= product.stock_quantity
                          ? 'Max in Cart'
                          : 'Add'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
