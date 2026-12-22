import { supabaseAdmin } from '../config/supabase.js';
import { HttpError } from '../middleware/errorHandler.js';

export async function listProducts(req, res) {
  const { search, category_id, include_inactive, low_stock } = req.query;
  const isPrivileged = req.user && ['admin', 'staff'].includes(req.user.role);

  let query = supabaseAdmin
    .from('products')
    .select('*, categories(id, name, slug)')
    .order('created_at', { ascending: false });

  if (!(isPrivileged && include_inactive === 'true')) {
    query = query.eq('is_active', true);
  }

  if (category_id && category_id !== 'all') {
    query = query.eq('category_id', category_id);
  }

  if (search && search.trim()) {
    const term = search.trim();
    query = query.or(`name.ilike.%${term}%,sku.ilike.%${term}%,barcode.ilike.%${term}%`);
  }

  const { data, error } = await query;
  if (error) throw error;

  let products = data || [];
  if (low_stock === 'true') {
    products = products.filter((p) => p.stock_quantity <= p.low_stock_threshold);
  }

  res.json({ products });
}

export async function getProduct(req, res) {
  const { id } = req.params;
  const { data, error } = await supabaseAdmin
    .from('products')
    .select('*, categories(id, name, slug)')
    .eq('id', id)
    .single();

  if (error || !data) {
    throw new HttpError(404, 'Product not found');
  }

  res.json({ product: data });
}

export async function createProduct(req, res) {
  const {
    sku,
    barcode,
    name,
    description,
    category_id,
    price,
    cost_price = 0,
    tax_rate = 0,
    stock_quantity = 0,
    low_stock_threshold = 5,
    image_url = null,
    is_active = true,
  } = req.body;

  if (!sku || !sku.trim() || !name || !name.trim()) {
    throw new HttpError(400, 'SKU and product name are required');
  }
  if (Number(price) < 0 || Number.isNaN(Number(price))) {
    throw new HttpError(400, 'Valid non-negative price is required');
  }
  if (Number(stock_quantity) < 0 || !Number.isInteger(Number(stock_quantity))) {
    throw new HttpError(400, 'Initial stock quantity must be a non-negative integer');
  }

  const payload = {
    sku: sku.trim().toUpperCase(),
    barcode: barcode && barcode.trim() ? barcode.trim() : null,
    name: name.trim(),
    description: description?.trim() || null,
    category_id: category_id || null,
    price: Number(price),
    cost_price: Number(cost_price) || 0,
    tax_rate: Number(tax_rate) || 0,
    stock_quantity: Number(stock_quantity),
    low_stock_threshold: Number(low_stock_threshold) >= 0 ? Number(low_stock_threshold) : 5,
    image_url: image_url || null,
    is_active: Boolean(is_active),
  };

  const { data, error } = await supabaseAdmin
    .from('products')
    .insert(payload)
    .select('*, categories(id, name, slug)')
    .single();

  if (error) throw error;

  if (payload.stock_quantity > 0) {
    await supabaseAdmin.from('inventory_logs').insert({
      product_id: data.id,
      change_amount: payload.stock_quantity,
      previous_stock: 0,
      new_stock: payload.stock_quantity,
      reason: 'restock',
      reference_id: 'Initial stock on product creation',
      created_by: req.user.id,
    });
  }

  res.status(201).json({ product: data });
}

export async function updateProduct(req, res) {
  const { id } = req.params;
  const {
    sku,
    barcode,
    name,
    description,
    category_id,
    price,
    cost_price,
    tax_rate,
    low_stock_threshold,
    image_url,
    is_active,
  } = req.body;

  const updates = {};
  if (sku !== undefined) updates.sku = sku.trim().toUpperCase();
  if (barcode !== undefined) updates.barcode = barcode && barcode.trim() ? barcode.trim() : null;
  if (name !== undefined) updates.name = name.trim();
  if (description !== undefined) updates.description = description?.trim() || null;
  if (category_id !== undefined) updates.category_id = category_id || null;
  if (price !== undefined) {
    if (Number(price) < 0 || Number.isNaN(Number(price))) {
      throw new HttpError(400, 'Price must be non-negative');
    }
    updates.price = Number(price);
  }
  if (cost_price !== undefined) updates.cost_price = Math.max(0, Number(cost_price) || 0);
  if (tax_rate !== undefined) updates.tax_rate = Math.max(0, Number(tax_rate) || 0);
  if (low_stock_threshold !== undefined) {
    updates.low_stock_threshold = Math.max(0, parseInt(low_stock_threshold, 10) || 0);
  }
  if (image_url !== undefined) updates.image_url = image_url || null;
  if (is_active !== undefined) updates.is_active = Boolean(is_active);

  const { data, error } = await supabaseAdmin
    .from('products')
    .update(updates)
    .eq('id', id)
    .select('*, categories(id, name, slug)')
    .single();

  if (error) throw error;
  if (!data) throw new HttpError(404, 'Product not found');

  res.json({ product: data });
}

export async function deleteProduct(req, res) {
  const { id } = req.params;
  const { error } = await supabaseAdmin.from('products').delete().eq('id', id);
  if (error) throw error;
  res.json({ message: 'Product deleted successfully' });
}

export async function listCategories(_req, res) {
  const { data, error } = await supabaseAdmin
    .from('categories')
    .select('*')
    .order('name', { ascending: true });

  if (error) throw error;
  res.json({ categories: data || [] });
}

export async function createCategory(req, res) {
  const { name } = req.body;
  if (!name || !name.trim()) {
    throw new HttpError(400, 'Category name is required');
  }
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  const { data, error } = await supabaseAdmin
    .from('categories')
    .insert({ name: name.trim(), slug })
    .select('*')
    .single();

  if (error) throw error;
  res.status(201).json({ category: data });
}

export async function updateCategory(req, res) {
  const { id } = req.params;
  const { name } = req.body;
  if (!name || !name.trim()) {
    throw new HttpError(400, 'Category name is required');
  }
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  const { data, error } = await supabaseAdmin
    .from('categories')
    .update({ name: name.trim(), slug })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  if (!data) throw new HttpError(404, 'Category not found');
  res.json({ category: data });
}

export async function deleteCategory(req, res) {
  const { id } = req.params;
  const { error } = await supabaseAdmin.from('categories').delete().eq('id', id);
  if (error) throw error;
  res.json({ message: 'Category deleted successfully' });
}
