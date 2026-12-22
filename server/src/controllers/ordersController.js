import { supabaseAdmin } from '../config/supabase.js';
import { HttpError } from '../middleware/errorHandler.js';

function validateOrderItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new HttpError(400, 'Order must contain at least one item');
  }

  return items.map((item) => {
    const qty = parseInt(item.quantity, 10);
    if (!item.product_id || !Number.isInteger(qty) || qty <= 0) {
      throw new HttpError(400, 'Each item must have a valid product_id and positive integer quantity');
    }
    return {
      product_id: item.product_id,
      quantity: qty,
    };
  });
}

export async function listOrders(req, res) {
  const { channel, order_status, search, mine, limit = 100 } = req.query;
  const maxLimit = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 300);
  const isPrivileged = ['admin', 'staff'].includes(req.user.role);

  let query = supabaseAdmin
    .from('orders')
    .select(
      '*, order_items(*), customer:profiles!orders_customer_id_fkey(id, full_name, email, phone)'
    )
    .order('created_at', { ascending: false })
    .limit(maxLimit);

  if (!isPrivileged || mine === 'true') {
    query = query.eq('customer_id', req.user.id);
  } else {
    if (channel && channel !== 'all') {
      query = query.eq('channel', channel);
    }
    if (order_status && order_status !== 'all') {
      query = query.eq('order_status', order_status);
    }
  }

  if (search && search.trim()) {
    const term = search.trim();
    query = query.or(
      `order_number.ilike.%${term}%,walkin_customer_name.ilike.%${term}%,walkin_customer_phone.ilike.%${term}%`
    );
  }

  const { data, error } = await query;
  if (error) throw error;

  res.json({ orders: data || [] });
}

export async function getOrderById(req, res) {
  const { id } = req.params;
  const { data, error } = await supabaseAdmin
    .from('orders')
    .select(
      '*, order_items(*), customer:profiles!orders_customer_id_fkey(id, full_name, email, phone)'
    )
    .eq('id', id)
    .single();

  if (error || !data) {
    throw new HttpError(404, 'Order not found');
  }

  const isPrivileged = ['admin', 'staff'].includes(req.user.role);
  if (!isPrivileged && data.customer_id !== req.user.id) {
    throw new HttpError(403, 'Access denied');
  }

  res.json({ order: data });
}

export async function createOnlineOrder(req, res) {
  const { items, shipping_address, payment_method = 'online_payment' } = req.body;
  const sanitizedItems = validateOrderItems(items);

  if (!shipping_address || !shipping_address.trim()) {
    throw new HttpError(400, 'Shipping address is required');
  }

  const allowedMethods = ['online_payment', 'card', 'upi', 'cash'];
  if (!allowedMethods.includes(payment_method)) {
    throw new HttpError(400, 'Invalid payment method for online order');
  }

  const paymentStatus = payment_method === 'cash' ? 'pending' : 'paid';

  const { data, error } = await supabaseAdmin.rpc('process_order_transaction', {
    p_channel: 'online',
    p_customer_id: req.user.id,
    p_walkin_customer_name: null,
    p_walkin_customer_phone: null,
    p_shipping_address: shipping_address.trim(),
    p_payment_method: payment_method,
    p_payment_status: paymentStatus,
    p_order_status: 'pending',
    p_discount_amount: 0,
    p_created_by: req.user.id,
    p_items: sanitizedItems,
  });

  if (error) {
    throw new HttpError(400, error.message);
  }

  res.status(201).json(data);
}

export async function createPosOrder(req, res) {
  const {
    items,
    walkin_customer_name = null,
    walkin_customer_phone = null,
    payment_method = 'cash',
    discount_amount = 0,
  } = req.body;

  const sanitizedItems = validateOrderItems(items);

  const allowedMethods = ['cash', 'upi', 'card'];
  if (!allowedMethods.includes(payment_method)) {
    throw new HttpError(400, 'POS payment method must be cash, upi, or card');
  }

  const discount = Math.max(0, Number(discount_amount) || 0);

  const { data, error } = await supabaseAdmin.rpc('process_order_transaction', {
    p_channel: 'offline_pos',
    p_customer_id: null,
    p_walkin_customer_name: walkin_customer_name,
    p_walkin_customer_phone: walkin_customer_phone,
    p_shipping_address: null,
    p_payment_method: payment_method,
    p_payment_status: 'paid',
    p_order_status: 'completed',
    p_discount_amount: discount,
    p_created_by: req.user.id,
    p_items: sanitizedItems,
  });

  if (error) {
    throw new HttpError(400, error.message);
  }

  res.status(201).json(data);
}

export async function updateOrderStatus(req, res) {
  const { id } = req.params;
  const { order_status } = req.body;

  const allowedStatuses = ['completed', 'pending', 'processing', 'shipped', 'delivered', 'cancelled'];
  if (!allowedStatuses.includes(order_status)) {
    throw new HttpError(400, `Invalid status. Allowed: ${allowedStatuses.join(', ')}`);
  }

  if (order_status === 'cancelled') {
    const { data, error } = await supabaseAdmin.rpc('cancel_order_and_restock', {
      p_order_id: id,
      p_user_id: req.user.id,
    });
    if (error) {
      throw new HttpError(400, error.message);
    }
    return res.json({ order: data, restocked: true });
  }

  const { data: existing, error: fetchErr } = await supabaseAdmin
    .from('orders')
    .select('id, order_status, payment_status')
    .eq('id', id)
    .single();

  if (fetchErr || !existing) {
    throw new HttpError(404, 'Order not found');
  }

  if (existing.order_status === 'cancelled') {
    throw new HttpError(400, 'Cannot change status of a cancelled order');
  }

  const updates = { order_status };
  if (order_status === 'delivered' || order_status === 'completed') {
    updates.payment_status = 'paid';
  }

  const { data, error } = await supabaseAdmin
    .from('orders')
    .update(updates)
    .eq('id', id)
    .select('*, order_items(*)')
    .single();

  if (error) throw error;
  res.json({ order: data, restocked: false });
}
