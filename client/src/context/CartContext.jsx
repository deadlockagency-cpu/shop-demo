import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useInventory } from './InventoryContext';

const CartContext = createContext(null);
const CART_STORAGE_KEY = 'omnishop_cart_v1';

export function CartProvider({ children }) {
  const { products } = useInventory();
  const [rawItems, setRawItems] = useState(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(rawItems));
    } catch {
      // Ignore storage quota errors
    }
  }, [rawItems]);

  // Sync cart items with live product prices and available stock
  const items = useMemo(() => {
    if (products.length === 0) return rawItems;
    const productMap = new Map(products.map((p) => [p.id, p]));

    return rawItems
      .map((item) => {
        const live = productMap.get(item.product_id);
        if (!live) return item;
        const maxQty = Math.max(0, live.stock_quantity);
        return {
          ...item,
          name: live.name,
          sku: live.sku,
          price: Number(live.price),
          tax_rate: Number(live.tax_rate || 0),
          image_url: live.image_url,
          stock_quantity: live.stock_quantity,
          is_active: live.is_active,
          quantity: maxQty === 0 ? 0 : Math.min(item.quantity, maxQty),
        };
      })
      .filter((item) => item.quantity > 0 && item.is_active !== false);
  }, [rawItems, products]);

  const addToCart = (product, quantity = 1) => {
    if (!product || product.stock_quantity <= 0) return;

    setRawItems((prev) => {
      const existing = prev.find((i) => i.product_id === product.id);
      if (existing) {
        const nextQty = Math.min(existing.quantity + quantity, product.stock_quantity);
        return prev.map((i) =>
          i.product_id === product.id ? { ...i, quantity: nextQty } : i
        );
      }
      return [
        ...prev,
        {
          product_id: product.id,
          name: product.name,
          sku: product.sku,
          price: Number(product.price),
          tax_rate: Number(product.tax_rate || 0),
          image_url: product.image_url,
          stock_quantity: product.stock_quantity,
          quantity: Math.min(quantity, product.stock_quantity),
        },
      ];
    });
  };

  const updateQuantity = (productId, quantity) => {
    const product = products.find((p) => p.id === productId);
    const maxStock = product ? product.stock_quantity : Infinity;

    if (quantity <= 0) {
      removeFromCart(productId);
      return;
    }

    setRawItems((prev) =>
      prev.map((i) =>
        i.product_id === productId
          ? { ...i, quantity: Math.min(quantity, maxStock) }
          : i
      )
    );
  };

  const removeFromCart = (productId) => {
    setRawItems((prev) => prev.filter((i) => i.product_id !== productId));
  };

  const clearCart = () => {
    setRawItems([]);
  };

  const totals = useMemo(() => {
    let subtotal = 0;
    let taxTotal = 0;
    let itemCount = 0;

    for (const item of items) {
      const lineSub = item.price * item.quantity;
      const lineTax = lineSub * ((item.tax_rate || 0) / 100);
      subtotal += lineSub;
      taxTotal += lineTax;
      itemCount += item.quantity;
    }

    return {
      subtotal: Number(subtotal.toFixed(2)),
      taxTotal: Number(taxTotal.toFixed(2)),
      grandTotal: Number((subtotal + taxTotal).toFixed(2)),
      itemCount,
    };
  }, [items]);

  return (
    <CartContext.Provider
      value={{
        items,
        addToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
        ...totals,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
