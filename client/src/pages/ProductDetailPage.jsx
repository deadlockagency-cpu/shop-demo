import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Minus, Plus, ShoppingCart, Package, Zap } from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { useCart } from '../context/CartContext';
import { formatCurrency, getStockBadge } from '../lib/format';

export default function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { products, loading } = useInventory();
  const { items: cartItems, addToCart } = useCart();
  const [qty, setQty] = useState(1);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setQty(1);
  }, [id]);

  const product = products.find((p) => p.id === id);
  const inCart = cartItems.find((i) => i.product_id === id)?.quantity || 0;
  const cartQtyMap = useMemo(
    () => new Map(cartItems.map((i) => [i.product_id, i.quantity])),
    [cartItems]
  );

  // Similar products in the same category (live from InventoryContext)
  const similarProducts = useMemo(() => {
    if (!product) return [];
    const sameCat = products.filter(
      (p) =>
        p.id !== product.id &&
        p.is_active !== false &&
        product.category_id &&
        p.category_id === product.category_id
    );
    if (sameCat.length >= 4) return sameCat.slice(0, 4);

    // Fill remaining slots with other active products if category has < 4
    const others = products.filter(
      (p) =>
        p.id !== product.id &&
        p.is_active !== false &&
        !sameCat.some((s) => s.id === p.id)
    );
    return [...sameCat, ...others].slice(0, 4);
  }, [products, product]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 text-center text-sm text-slate-500">
        Loading product details...
      </div>
    );
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 text-center">
        <h1 className="text-xl font-semibold text-slate-900">Product not found</h1>
        <Link to="/" className="mt-4 inline-block text-sm font-medium text-slate-700 underline">
          Back to Storefront
        </Link>
      </div>
    );
  }

  const badge = getStockBadge(product.stock_quantity, product.low_stock_threshold);
  const availableToAdd = Math.max(0, product.stock_quantity - inCart);

  const handleBuyNow = () => {
    if (availableToAdd <= 0) return;
    addToCart(product, qty);
    navigate('/cart');
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-12">
      <div>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Storefront
        </Link>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          <div className="aspect-square overflow-hidden rounded-2xl bg-slate-100 flex items-center justify-center">
            {product.image_url ? (
              <img
                src={product.image_url}
                alt={product.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <Package className="h-16 w-16 text-slate-300" />
            )}
          </div>

          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.className}`}
              >
                {badge.label}
              </span>
              {product.categories?.name && (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  {product.categories.name}
                </span>
              )}
            </div>

            <h1 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {product.name}
            </h1>
            <p className="mt-1 font-mono text-xs text-slate-400">
              SKU: {product.sku}
              {product.barcode ? ` • Barcode: ${product.barcode}` : ''}
            </p>

            <div className="mt-5 flex items-baseline gap-2">
              <span className="text-3xl font-bold text-slate-900">
                {formatCurrency(product.price)}
              </span>
              {Number(product.tax_rate) > 0 && (
                <span className="text-sm text-slate-500">
                  + {product.tax_rate}% tax
                </span>
              )}
            </div>

            <p className="mt-4 text-sm leading-relaxed text-slate-600">
              {product.description || 'No description provided for this item.'}
            </p>

            <div className="mt-auto pt-8 space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50">
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="p-3 text-slate-600 hover:text-slate-900"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-10 text-center text-sm font-semibold">{qty}</span>
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.min(Math.max(1, availableToAdd), q + 1))}
                    disabled={qty >= availableToAdd}
                    className="p-3 text-slate-600 hover:text-slate-900 disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={availableToAdd <= 0}
                  onClick={() => {
                    addToCart(product, qty);
                    setQty(1);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                >
                  <ShoppingCart className="h-4 w-4" />
                  {product.stock_quantity <= 0
                    ? 'Out of Stock'
                    : availableToAdd <= 0
                    ? 'Max Available in Cart'
                    : 'Add to Cart'}
                </button>

                {availableToAdd > 0 && (
                  <button
                    type="button"
                    onClick={handleBuyNow}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-900 bg-white px-4 py-3 text-sm font-semibold text-slate-900 hover:bg-slate-50"
                  >
                    <Zap className="h-4 w-4" />
                    Buy Now
                  </button>
                )}
              </div>

              {inCart > 0 && (
                <p className="text-xs text-slate-500">
                  You currently have {inCart} in your cart ({product.stock_quantity} total in stock).
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Similar Category Products */}
      {similarProducts.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-slate-900">
                {product.categories?.name
                  ? `Similar in ${product.categories.name}`
                  : 'You Might Also Like'}
              </h2>
              <p className="text-xs text-slate-500">
                Related products with live in-store availability
              </p>
            </div>
            <Link
              to="/"
              className="text-xs font-semibold text-slate-700 hover:text-slate-900 hover:underline"
            >
              View full catalog →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {similarProducts.map((sim) => {
              const simBadge = getStockBadge(sim.stock_quantity, sim.low_stock_threshold);
              const simInCart = cartQtyMap.get(sim.id) || 0;
              const simMax = sim.stock_quantity <= 0 || simInCart >= sim.stock_quantity;

              return (
                <div
                  key={sim.id}
                  className="group flex flex-col rounded-2xl border border-slate-200 bg-white overflow-hidden transition-shadow hover:shadow-md"
                >
                  <Link
                    to={`/product/${sim.id}`}
                    className="relative aspect-[4/3] bg-slate-100 overflow-hidden"
                  >
                    {sim.image_url ? (
                      <img
                        src={sim.image_url}
                        alt={sim.name}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-slate-300">
                        <Package className="h-10 w-10" />
                      </div>
                    )}
                    <span
                      className={`absolute top-2.5 left-2.5 inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${simBadge.className}`}
                    >
                      {simBadge.label}
                    </span>
                  </Link>

                  <div className="flex flex-1 flex-col p-4">
                    <Link
                      to={`/product/${sim.id}`}
                      className="text-sm font-semibold text-slate-900 hover:underline line-clamp-2"
                    >
                      {sim.name}
                    </Link>
                    {sim.categories?.name && (
                      <span className="mt-1 text-[11px] text-slate-500">
                        {sim.categories.name}
                      </span>
                    )}

                    <div className="mt-auto pt-3 flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {formatCurrency(sim.price)}
                      </span>
                      <button
                        type="button"
                        disabled={simMax}
                        onClick={() => addToCart(sim, 1)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500"
                      >
                        <ShoppingCart className="h-3 w-3" />
                        Add
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
