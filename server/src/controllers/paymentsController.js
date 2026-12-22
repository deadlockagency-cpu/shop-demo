import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import { supabaseAdmin } from '../config/supabase.js';
import { HttpError } from '../middleware/errorHandler.js';

function getRazorpayClient() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new HttpError(500, 'Razorpay credentials are not configured on the server.');
  }
  return {
    client: new Razorpay({ key_id: keyId, key_secret: keySecret }),
    keyId,
    keySecret,
    currency: process.env.RAZORPAY_CURRENCY || 'INR',
  };
}

function sanitizeItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new HttpError(400, 'Order must contain at least one item.');
  }
  return items.map((item) => {
    const qty = parseInt(item.quantity, 10);
    if (!item.product_id || !Number.isInteger(qty) || qty <= 0) {
      throw new HttpError(400, 'Each item must have a valid product_id and positive integer quantity.');
    }
    return { product_id: item.product_id, quantity: qty };
  });
}

export async function createRazorpayOrder(req, res) {
  const { items, shipping_address } = req.body;
  const sanitized = sanitizeItems(items);

  if (!shipping_address || !shipping_address.trim()) {
    throw new HttpError(400, 'Shipping address is required before payment.');
  }

  // Aggregate quantities per product_id
  const qtyByProduct = new Map();
  for (const item of sanitized) {
    qtyByProduct.set(item.product_id, (qtyByProduct.get(item.product_id) || 0) + item.quantity);
  }

  const productIds = [...qtyByProduct.keys()];
  const { data: products, error } = await supabaseAdmin
    .from('products')
    .select('id, name, price, tax_rate, stock_quantity, is_active')
    .in('id', productIds);

  if (error) throw error;

  const productMap = new Map((products || []).map((p) => [p.id, p]));
  let subtotal = 0;
  let taxTotal = 0;

  for (const [productId, requestedQty] of qtyByProduct.entries()) {
    const product = productMap.get(productId);
    if (!product) {
      throw new HttpError(404, `Product not found: ${productId}`);
    }
    if (!product.is_active) {
      throw new HttpError(400, `Product "${product.name}" is currently unavailable.`);
    }
    if (product.stock_quantity < requestedQty) {
      throw new HttpError(
        400,
        `Insufficient stock for "${product.name}": available ${product.stock_quantity}, requested ${requestedQty}.`
      );
    }

    const lineSub = Math.round(Number(product.price) * requestedQty * 100) / 100;
    const lineTax = Math.round(lineSub * (Number(product.tax_rate || 0) / 100) * 100) / 100;
    subtotal += lineSub;
    taxTotal += lineTax;
  }

  const grandTotal = Math.round((subtotal + taxTotal) * 100) / 100;
  const amountInSubunits = Math.round(grandTotal * 100);

  if (amountInSubunits <= 0) {
    throw new HttpError(400, 'Order total must be greater than zero.');
  }

  const { client, keyId, currency } = getRazorpayClient();
  const rzpOrder = await client.orders.create({
    amount: amountInSubunits,
    currency,
    receipt: `rcpt_${Date.now()}`,
    notes: {
      customer_id: req.user.id,
    },
  });

  res.json({
    razorpay_order_id: rzpOrder.id,
    amount: rzpOrder.amount,
    currency: rzpOrder.currency,
    key_id: keyId,
    summary: {
      subtotal: Number(subtotal.toFixed(2)),
      taxTotal: Number(taxTotal.toFixed(2)),
      grandTotal,
    },
  });
}

export async function verifyRazorpayAndCreateOrder(req, res) {
  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    items,
    shipping_address,
  } = req.body;

  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    throw new HttpError(400, 'Missing Razorpay payment verification fields.');
  }
  if (!shipping_address || !shipping_address.trim()) {
    throw new HttpError(400, 'Shipping address is required.');
  }

  const sanitized = sanitizeItems(items);
  const { keySecret } = getRazorpayClient();

  const expectedSignature = crypto
    .createHmac('sha256', keySecret)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');

  if (expectedSignature !== razorpay_signature) {
    throw new HttpError(400, 'Invalid Razorpay payment signature.');
  }

  const { data, error } = await supabaseAdmin.rpc('process_order_transaction', {
    p_channel: 'online',
    p_customer_id: req.user.id,
    p_walkin_customer_name: null,
    p_walkin_customer_phone: null,
    p_shipping_address: shipping_address.trim(),
    p_payment_method: 'online_payment',
    p_payment_status: 'paid',
    p_order_status: 'pending',
    p_discount_amount: 0,
    p_created_by: req.user.id,
    p_items: sanitized,
  });

  if (error) {
    throw new HttpError(400, error.message);
  }

  res.status(201).json({
    ...data,
    razorpay_payment_id,
    razorpay_order_id,
  });
}
