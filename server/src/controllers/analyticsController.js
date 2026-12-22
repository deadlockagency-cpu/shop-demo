import { supabaseAdmin } from '../config/supabase.js';

export async function getAnalyticsSummary(_req, res) {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const todayIso = startOfDay.toISOString();

  // Build 7-day window keys (YYYY-MM-DD)
  const dayBuckets = [];
  const dayMap = new Map();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(startOfDay);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    const entry = { date: key, label, online: 0, pos: 0, total: 0 };
    dayBuckets.push(entry);
    dayMap.set(key, entry);
  }

  const [ordersRes, orderItemsRes, productsRes, recentRes] = await Promise.all([
    supabaseAdmin
      .from('orders')
      .select('id, channel, total_amount, payment_method, order_status, created_at')
      .neq('order_status', 'cancelled'),
    supabaseAdmin
      .from('order_items')
      .select('product_id, product_name, quantity, line_total, orders!inner(order_status)')
      .neq('orders.order_status', 'cancelled'),
    supabaseAdmin
      .from('products')
      .select('id, sku, name, price, cost_price, stock_quantity, low_stock_threshold, is_active')
      .order('stock_quantity', { ascending: true }),
    supabaseAdmin
      .from('orders')
      .select(
        'id, order_number, channel, total_amount, payment_method, payment_status, order_status, walkin_customer_name, created_at, customer:profiles!orders_customer_id_fkey(full_name, email)'
      )
      .order('created_at', { ascending: false })
      .limit(10),
  ]);

  if (ordersRes.error) throw ordersRes.error;
  if (orderItemsRes.error) throw orderItemsRes.error;
  if (productsRes.error) throw productsRes.error;
  if (recentRes.error) throw recentRes.error;

  const activeOrders = ordersRes.data || [];
  const orderItems = orderItemsRes.data || [];
  const products = productsRes.data || [];

  let todayOnlineSales = 0;
  let todayPosSales = 0;
  let totalOnlineSales = 0;
  let totalPosSales = 0;
  let pendingOnlineOrders = 0;
  const paymentTotals = {};

  for (const order of activeOrders) {
    const amount = Number(order.total_amount) || 0;
    const isToday = order.created_at >= todayIso;
    const dayKey = order.created_at.slice(0, 10);
    const bucket = dayMap.get(dayKey);

    paymentTotals[order.payment_method] =
      (paymentTotals[order.payment_method] || 0) + amount;

    if (order.channel === 'online') {
      totalOnlineSales += amount;
      if (isToday) todayOnlineSales += amount;
      if (['pending', 'processing'].includes(order.order_status)) {
        pendingOnlineOrders += 1;
      }
      if (bucket) {
        bucket.online += amount;
        bucket.total += amount;
      }
    } else if (order.channel === 'offline_pos') {
      totalPosSales += amount;
      if (isToday) todayPosSales += amount;
      if (bucket) {
        bucket.pos += amount;
        bucket.total += amount;
      }
    }
  }

  // Top selling products
  const productSalesMap = new Map();
  for (const item of orderItems) {
    const key = item.product_id || item.product_name;
    const existing = productSalesMap.get(key) || {
      product_id: item.product_id,
      product_name: item.product_name,
      units_sold: 0,
      revenue: 0,
    };
    existing.units_sold += Number(item.quantity) || 0;
    existing.revenue += Number(item.line_total) || 0;
    productSalesMap.set(key, existing);
  }

  const topProducts = [...productSalesMap.values()]
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5)
    .map((p) => ({ ...p, revenue: Number(p.revenue.toFixed(2)) }));

  const lowStockProducts = products.filter(
    (p) => p.stock_quantity <= p.low_stock_threshold
  );
  const outOfStockCount = products.filter((p) => p.stock_quantity === 0).length;

  let inventoryRetailValue = 0;
  let inventoryCostValue = 0;
  for (const p of products) {
    const qty = Number(p.stock_quantity) || 0;
    inventoryRetailValue += qty * (Number(p.price) || 0);
    inventoryCostValue += qty * (Number(p.cost_price) || 0);
  }

  res.json({
    kpis: {
      todayOnlineSales: Number(todayOnlineSales.toFixed(2)),
      todayPosSales: Number(todayPosSales.toFixed(2)),
      combinedTodayRevenue: Number((todayOnlineSales + todayPosSales).toFixed(2)),
      totalOnlineSales: Number(totalOnlineSales.toFixed(2)),
      totalPosSales: Number(totalPosSales.toFixed(2)),
      totalCombinedRevenue: Number((totalOnlineSales + totalPosSales).toFixed(2)),
      totalOrdersCount: activeOrders.length,
      pendingOnlineOrders,
      lowStockCount: lowStockProducts.length,
      outOfStockCount,
      totalProducts: products.length,
      inventoryRetailValue: Number(inventoryRetailValue.toFixed(2)),
      inventoryCostValue: Number(inventoryCostValue.toFixed(2)),
    },
    dailyTrend: dayBuckets.map((d) => ({
      ...d,
      online: Number(d.online.toFixed(2)),
      pos: Number(d.pos.toFixed(2)),
      total: Number(d.total.toFixed(2)),
    })),
    paymentBreakdown: Object.entries(paymentTotals).map(([method, amount]) => ({
      method,
      amount: Number(amount.toFixed(2)),
    })),
    topProducts,
    lowStockProducts: lowStockProducts.slice(0, 12),
    recentOrders: recentRes.data || [],
  });
}
