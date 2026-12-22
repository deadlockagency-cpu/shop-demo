import { supabaseAdmin } from '../config/supabase.js';
import { HttpError } from '../middleware/errorHandler.js';

export async function adjustStock(req, res) {
  const { product_id, change_amount, reason = 'manual_adjustment', note = null } = req.body;

  if (!product_id) {
    throw new HttpError(400, 'product_id is required');
  }

  const delta = parseInt(change_amount, 10);
  if (!Number.isInteger(delta) || delta === 0) {
    throw new HttpError(400, 'change_amount must be a non-zero integer');
  }

  const allowedReasons = ['restock', 'manual_adjustment'];
  if (!allowedReasons.includes(reason)) {
    throw new HttpError(400, `reason must be one of: ${allowedReasons.join(', ')}`);
  }

  const { data, error } = await supabaseAdmin.rpc('adjust_inventory_stock', {
    p_product_id: product_id,
    p_change_amount: delta,
    p_reason: reason,
    p_user_id: req.user.id,
    p_note: note,
  });

  if (error) {
    throw new HttpError(400, error.message);
  }

  res.json(data);
}

export async function getInventoryLogs(req, res) {
  const { product_id, reason, limit = 100 } = req.query;
  const maxLimit = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 500);

  let query = supabaseAdmin
    .from('inventory_logs')
    .select('*, products(id, name, sku), profiles!inventory_logs_created_by_fkey(id, full_name, email)')
    .order('created_at', { ascending: false })
    .limit(maxLimit);

  if (product_id) {
    query = query.eq('product_id', product_id);
  }
  if (reason && reason !== 'all') {
    query = query.eq('reason', reason);
  }

  const { data, error } = await query;
  if (error) throw error;

  res.json({ logs: data || [] });
}
