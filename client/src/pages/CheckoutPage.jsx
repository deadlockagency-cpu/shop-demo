import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  CreditCard,
  Lock,
  ShieldCheck,
  Banknote,
  Package,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { apiRequest } from '../lib/api';
import { formatCurrency } from '../lib/format';
import InvoiceModal from '../components/InvoiceModal';

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function CheckoutPage() {
  const { profile, user } = useAuth();
  const { items, subtotal, taxTotal, grandTotal, clearCart } = useCart();
  const navigate = useNavigate();

  const [shippingAddress, setShippingAddress] = useState(profile?.address || '');
  const [paymentMethod, setPaymentMethod] = useState('razorpay'); // 'razorpay' | 'cash'
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [completedOrder, setCompletedOrder] = useState(null);

  if (completedOrder) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <h1 className="mt-4 text-2xl font-bold text-slate-900">Order Confirmed!</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Order{' '}
          <span className="font-mono font-semibold text-slate-900">
            {completedOrder.order.order_number}
          </span>{' '}
          has been placed and inventory has been reserved.
        </p>
        {completedOrder.razorpay_payment_id && (
          <p className="mt-1 font-mono text-xs text-emerald-700">
            Razorpay Payment ID: {completedOrder.razorpay_payment_id}
          </p>
        )}

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/my-orders')}
            className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            View My Orders
          </button>
          <Link
            to="/"
            className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Continue Shopping
          </Link>
        </div>

        <InvoiceModal
          order={completedOrder.order}
          items={completedOrder.items}
          onClose={() => navigate('/my-orders')}
        />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-xl font-semibold text-slate-900">Nothing to checkout</h1>
        <Link to="/" className="mt-4 inline-block text-sm text-slate-700 underline">
          Return to Storefront
        </Link>
      </div>
    );
  }

  const orderItemsPayload = items.map((i) => ({
    product_id: i.product_id,
    quantity: i.quantity,
  }));

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    setError('');

    if (!shippingAddress.trim()) {
      setError('Please enter a shipping address.');
      return;
    }

    setSubmitting(true);

    try {
      if (paymentMethod === 'cash') {
        const result = await apiRequest('/orders/online', {
          method: 'POST',
          body: JSON.stringify({
            shipping_address: shippingAddress,
            payment_method: 'cash',
            items: orderItemsPayload,
          }),
        });
        clearCart();
        setCompletedOrder(result);
        setSubmitting(false);
        return;
      }

      // Razorpay Checkout Flow
      const loaded = await loadRazorpayScript();
      if (!loaded) {
        throw new Error('Failed to load Razorpay Checkout SDK. Check your connection.');
      }

      const rzpOrder = await apiRequest('/payments/razorpay/create-order', {
        method: 'POST',
        body: JSON.stringify({
          shipping_address: shippingAddress,
          items: orderItemsPayload,
        }),
      });

      const options = {
        key: rzpOrder.key_id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        name: 'OmniShop Retail',
        description: `Order Payment (${items.length} item${items.length > 1 ? 's' : ''})`,
        order_id: rzpOrder.razorpay_order_id,
        prefill: {
          name: profile?.full_name || '',
          email: profile?.email || user?.email || '',
          contact: profile?.phone || '',
        },
        theme: {
          color: '#0f172a',
        },
        handler: async (response) => {
          try {
            const verified = await apiRequest('/payments/razorpay/verify-and-order', {
              method: 'POST',
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                shipping_address: shippingAddress,
                items: orderItemsPayload,
              }),
            });
            clearCart();
            setCompletedOrder(verified);
          } catch (verifyErr) {
            setError(
              verifyErr.message ||
                'Payment succeeded but order verification failed. Contact support.'
            );
          } finally {
            setSubmitting(false);
          }
        },
        modal: {
          ondismiss: () => {
            setSubmitting(false);
          },
        },
      };

      const razorpayInstance = new window.Razorpay(options);
      razorpayInstance.on('payment.failed', (resp) => {
        setError(resp.error?.description || 'Razorpay payment failed. Please try again.');
        setSubmitting(false);
      });
      razorpayInstance.open();
    } catch (err) {
      setError(err.message || 'Failed to initiate checkout');
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Checkout</h1>
      <p className="mt-1 text-sm text-slate-500">
        Complete your shipping details and pay securely via Razorpay or Cash on Delivery.
      </p>

      {error && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <form onSubmit={handlePlaceOrder} className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">Shipping Address</h2>
            <textarea
              required
              rows={3}
              value={shippingAddress}
              onChange={(e) => setShippingAddress(e.target.value)}
              placeholder="Enter full street address, city, state, and postal code"
              className="mt-3 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
            />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Payment Method</h2>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <ShieldCheck className="h-4 w-4" />
                256-bit Encrypted
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                  paymentMethod === 'razorpay'
                    ? 'border-slate-900 bg-slate-50 text-slate-900'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="razorpay"
                  checked={paymentMethod === 'razorpay'}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="mt-1 accent-slate-900"
                />
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <CreditCard className="h-4 w-4 text-slate-700" />
                    Pay Online (Razorpay)
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Cards, UPI, Netbanking &amp; Wallets
                  </p>
                </div>
              </label>

              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                  paymentMethod === 'cash'
                    ? 'border-slate-900 bg-slate-50 text-slate-900'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="cash"
                  checked={paymentMethod === 'cash'}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="mt-1 accent-slate-900"
                />
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Banknote className="h-4 w-4 text-slate-700" />
                    Cash on Delivery
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Pay in cash when your order arrives
                  </p>
                </div>
              </label>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm h-fit">
          <h2 className="text-base font-semibold text-slate-900">Order Summary</h2>
          <div className="mt-4 divide-y divide-slate-100 text-sm">
            {items.map((item) => (
              <div key={item.product_id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-9 w-9 shrink-0 rounded-lg bg-slate-100 overflow-hidden flex items-center justify-center">
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Package className="h-4 w-4 text-slate-300" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-slate-800 font-medium truncate">{item.name}</p>
                    <p className="text-xs text-slate-400">Qty: {item.quantity}</p>
                  </div>
                </div>
                <span className="font-medium text-slate-900 shrink-0">
                  {formatCurrency(item.price * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-4 border-t border-slate-200 pt-4 space-y-2 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>{formatCurrency(subtotal)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Tax</span>
              <span>{formatCurrency(taxTotal)}</span>
            </div>
            <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-100">
              <span>Total</span>
              <span>{formatCurrency(grandTotal)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Lock className="h-4 w-4" />
            {submitting
              ? 'Processing...'
              : paymentMethod === 'razorpay'
              ? `Pay ${formatCurrency(grandTotal)} with Razorpay`
              : 'Place Cash on Delivery Order'}
          </button>
        </div>
      </form>
    </div>
  );
}
