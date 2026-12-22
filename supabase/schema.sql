-- ============================================================================
-- Unified Omnichannel E-Commerce, Inventory & Offline POS Billing System
-- Complete Supabase PostgreSQL Schema, RLS Policies, Realtime & Atomic RPCs
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  email TEXT,
  phone TEXT,
  address TEXT,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('admin', 'staff', 'customer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT NOT NULL UNIQUE,
  barcode TEXT UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  price NUMERIC(12, 2) NOT NULL CHECK (price >= 0),
  cost_price NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
  tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (tax_rate >= 0),
  stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  image_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE SEQUENCE IF NOT EXISTS public.order_number_seq START 1 INCREMENT 1;

CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE,
  channel TEXT NOT NULL CHECK (channel IN ('online', 'offline_pos')),
  customer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  walkin_customer_name TEXT,
  walkin_customer_phone TEXT,
  shipping_address TEXT,
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'upi', 'card', 'online_payment')),
  payment_status TEXT NOT NULL DEFAULT 'paid' CHECK (payment_status IN ('paid', 'pending', 'refunded')),
  order_status TEXT NOT NULL DEFAULT 'pending' CHECK (order_status IN ('completed', 'pending', 'processing', 'shipped', 'delivered', 'cancelled')),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
  tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  line_total NUMERIC(12, 2) NOT NULL CHECK (line_total >= 0)
);

CREATE TABLE IF NOT EXISTS public.inventory_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  change_amount INTEGER NOT NULL,
  previous_stock INTEGER NOT NULL,
  new_stock INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('online_order', 'pos_sale', 'restock', 'manual_adjustment', 'order_cancelled')),
  reference_id TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 2. INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_products_category_id ON public.products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_is_active ON public.products(is_active);
CREATE INDEX IF NOT EXISTS idx_products_stock_low ON public.products(stock_quantity, low_stock_threshold);

CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON public.orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_channel ON public.orders(channel);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(order_status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product_id ON public.order_items(product_id);

CREATE INDEX IF NOT EXISTS idx_inventory_logs_product_id ON public.inventory_logs(product_id);
CREATE INDEX IF NOT EXISTS idx_inventory_logs_reason ON public.inventory_logs(reason);
CREATE INDEX IF NOT EXISTS idx_inventory_logs_created_at ON public.inventory_logs(created_at DESC);

-- ============================================================================
-- 3. TRIGGERS (Auto Profile Creation & Updated Timestamp)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, phone, address, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'phone', ''),
    COALESCE(NEW.raw_user_meta_data->>'address', ''),
    'customer'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 4. HELPER FUNCTIONS FOR RLS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = (SELECT auth.uid());
$$;

-- ============================================================================
-- 5. ROW-LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_logs ENABLE ROW LEVEL SECURITY;

-- Profiles
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  USING (id = (SELECT auth.uid()) OR public.current_user_role() IN ('admin', 'staff'));

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (id = (SELECT auth.uid()))
  WITH CHECK (
    id = (SELECT auth.uid())
    AND role = (SELECT role FROM public.profiles WHERE id = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Admins can manage all profiles" ON public.profiles;
CREATE POLICY "Admins can manage all profiles"
  ON public.profiles FOR ALL
  USING (public.current_user_role() = 'admin');

-- Categories
DROP POLICY IF EXISTS "Public can view categories" ON public.categories;
CREATE POLICY "Public can view categories"
  ON public.categories FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins can manage categories" ON public.categories;
CREATE POLICY "Admins can manage categories"
  ON public.categories FOR ALL
  USING (public.current_user_role() = 'admin');

-- Products
DROP POLICY IF EXISTS "Public can view active products" ON public.products;
CREATE POLICY "Public can view active products"
  ON public.products FOR SELECT
  USING (is_active = true OR public.current_user_role() IN ('admin', 'staff'));

DROP POLICY IF EXISTS "Admins can manage products" ON public.products;
CREATE POLICY "Admins can manage products"
  ON public.products FOR ALL
  USING (public.current_user_role() = 'admin');

-- Orders
DROP POLICY IF EXISTS "Customers can view own orders" ON public.orders;
CREATE POLICY "Customers can view own orders"
  ON public.orders FOR SELECT
  USING (
    customer_id = (SELECT auth.uid())
    OR public.current_user_role() IN ('admin', 'staff')
  );

DROP POLICY IF EXISTS "Admins and staff can manage orders" ON public.orders;
CREATE POLICY "Admins and staff can manage orders"
  ON public.orders FOR ALL
  USING (public.current_user_role() IN ('admin', 'staff'));

-- Order Items
DROP POLICY IF EXISTS "Users can view own order items" ON public.order_items;
CREATE POLICY "Users can view own order items"
  ON public.order_items FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id
        AND (o.customer_id = (SELECT auth.uid()) OR public.current_user_role() IN ('admin', 'staff'))
    )
  );

DROP POLICY IF EXISTS "Admins and staff can manage order items" ON public.order_items;
CREATE POLICY "Admins and staff can manage order items"
  ON public.order_items FOR ALL
  USING (public.current_user_role() IN ('admin', 'staff'));

-- Inventory Logs
DROP POLICY IF EXISTS "Admins can view inventory logs" ON public.inventory_logs;
CREATE POLICY "Admins can view inventory logs"
  ON public.inventory_logs FOR SELECT
  USING (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "Admins can insert inventory logs" ON public.inventory_logs;
CREATE POLICY "Admins can insert inventory logs"
  ON public.inventory_logs FOR INSERT
  WITH CHECK (public.current_user_role() = 'admin');

-- ============================================================================
-- 6. ATOMIC POSTGRESQL RPC FUNCTIONS
-- ============================================================================

-- 6A. Atomic Order Processing (Online & Offline POS)
CREATE OR REPLACE FUNCTION public.process_order_transaction(
  p_channel TEXT,
  p_customer_id UUID DEFAULT NULL,
  p_walkin_customer_name TEXT DEFAULT NULL,
  p_walkin_customer_phone TEXT DEFAULT NULL,
  p_shipping_address TEXT DEFAULT NULL,
  p_payment_method TEXT DEFAULT 'cash',
  p_payment_status TEXT DEFAULT 'paid',
  p_order_status TEXT DEFAULT 'completed',
  p_discount_amount NUMERIC DEFAULT 0,
  p_created_by UUID DEFAULT NULL,
  p_items JSONB DEFAULT '[]'::JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order_id UUID;
  v_order_number TEXT;
  v_subtotal NUMERIC(12, 2) := 0;
  v_tax_total NUMERIC(12, 2) := 0;
  v_discount NUMERIC(12, 2) := GREATEST(0, COALESCE(p_discount_amount, 0));
  v_total NUMERIC(12, 2) := 0;
  v_item RECORD;
  v_product RECORD;
  v_line_subtotal NUMERIC(12, 2);
  v_line_tax NUMERIC(12, 2);
  v_line_total NUMERIC(12, 2);
  v_new_stock INTEGER;
  v_reason TEXT;
  v_created_items JSONB := '[]'::JSONB;
BEGIN
  IF p_channel NOT IN ('online', 'offline_pos') THEN
    RAISE EXCEPTION 'Invalid order channel: %', p_channel;
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Order must contain at least one item';
  END IF;

  v_reason := CASE WHEN p_channel = 'online' THEN 'online_order' ELSE 'pos_sale' END;

  -- Generate sequential order number e.g. INV-2026-0001
  v_order_number := 'INV-' || EXTRACT(YEAR FROM now())::TEXT || '-' || LPAD(nextval('public.order_number_seq')::TEXT, 4, '0');

  -- Insert order shell first (totals updated after locking & computing items)
  INSERT INTO public.orders (
    order_number,
    channel,
    customer_id,
    walkin_customer_name,
    walkin_customer_phone,
    shipping_address,
    subtotal,
    tax_amount,
    discount_amount,
    total_amount,
    payment_method,
    payment_status,
    order_status,
    created_by
  )
  VALUES (
    v_order_number,
    p_channel,
    p_customer_id,
    NULLIF(TRIM(COALESCE(p_walkin_customer_name, '')), ''),
    NULLIF(TRIM(COALESCE(p_walkin_customer_phone, '')), ''),
    NULLIF(TRIM(COALESCE(p_shipping_address, '')), ''),
    0,
    0,
    v_discount,
    0,
    p_payment_method,
    p_payment_status,
    p_order_status,
    p_created_by
  )
  RETURNING id INTO v_order_id;

  -- Aggregate duplicate product_ids and lock in deterministic UUID order to prevent deadlocks
  FOR v_item IN
    SELECT
      (elem->>'product_id')::UUID AS product_id,
      SUM((elem->>'quantity')::INTEGER) AS quantity
    FROM jsonb_array_elements(p_items) AS elem
    GROUP BY (elem->>'product_id')::UUID
    ORDER BY (elem->>'product_id')::UUID
  LOOP
    IF v_item.quantity IS NULL OR v_item.quantity <= 0 THEN
      RAISE EXCEPTION 'Item quantity must be greater than zero';
    END IF;

    SELECT *
    INTO v_product
    FROM public.products
    WHERE id = v_item.product_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product not found: %', v_item.product_id;
    END IF;

    IF p_channel = 'online' AND NOT v_product.is_active THEN
      RAISE EXCEPTION 'Product "%" is currently unavailable', v_product.name;
    END IF;

    IF v_product.stock_quantity < v_item.quantity THEN
      RAISE EXCEPTION 'Insufficient stock for "%": available %, requested %',
        v_product.name, v_product.stock_quantity, v_item.quantity;
    END IF;

    v_line_subtotal := ROUND(v_product.price * v_item.quantity, 2);
    v_line_tax := ROUND(v_line_subtotal * (COALESCE(v_product.tax_rate, 0) / 100.0), 2);
    v_line_total := v_line_subtotal + v_line_tax;

    v_subtotal := v_subtotal + v_line_subtotal;
    v_tax_total := v_tax_total + v_line_tax;

    v_new_stock := v_product.stock_quantity - v_item.quantity;

    UPDATE public.products
    SET stock_quantity = v_new_stock
    WHERE id = v_product.id;

    INSERT INTO public.order_items (
      order_id,
      product_id,
      product_name,
      quantity,
      unit_price,
      tax_amount,
      line_total
    )
    VALUES (
      v_order_id,
      v_product.id,
      v_product.name,
      v_item.quantity,
      v_product.price,
      v_line_tax,
      v_line_total
    );

    INSERT INTO public.inventory_logs (
      product_id,
      change_amount,
      previous_stock,
      new_stock,
      reason,
      reference_id,
      created_by
    )
    VALUES (
      v_product.id,
      -v_item.quantity,
      v_product.stock_quantity,
      v_new_stock,
      v_reason,
      v_order_number,
      p_created_by
    );

    v_created_items := v_created_items || jsonb_build_object(
      'product_id', v_product.id,
      'product_name', v_product.name,
      'sku', v_product.sku,
      'quantity', v_item.quantity,
      'unit_price', v_product.price,
      'tax_rate', v_product.tax_rate,
      'tax_amount', v_line_tax,
      'line_total', v_line_total
    );
  END LOOP;

  v_total := GREATEST(0, ROUND(v_subtotal + v_tax_total - v_discount, 2));

  UPDATE public.orders
  SET
    subtotal = v_subtotal,
    tax_amount = v_tax_total,
    discount_amount = LEAST(v_discount, v_subtotal + v_tax_total),
    total_amount = v_total
  WHERE id = v_order_id;

  RETURN (
    SELECT jsonb_build_object(
      'order', to_jsonb(o.*),
      'items', v_created_items
    )
    FROM public.orders o
    WHERE o.id = v_order_id
  );
END;
$$;

-- 6B. Atomic Restock / Manual Stock Adjustment
CREATE OR REPLACE FUNCTION public.adjust_inventory_stock(
  p_product_id UUID,
  p_change_amount INTEGER,
  p_reason TEXT,
  p_user_id UUID DEFAULT NULL,
  p_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_product RECORD;
  v_new_stock INTEGER;
  v_log RECORD;
BEGIN
  IF p_change_amount = 0 THEN
    RAISE EXCEPTION 'Stock change amount cannot be zero';
  END IF;

  IF p_reason NOT IN ('restock', 'manual_adjustment', 'online_order', 'pos_sale', 'order_cancelled') THEN
    RAISE EXCEPTION 'Invalid inventory adjustment reason: %', p_reason;
  END IF;

  SELECT *
  INTO v_product
  FROM public.products
  WHERE id = p_product_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product not found: %', p_product_id;
  END IF;

  v_new_stock := v_product.stock_quantity + p_change_amount;

  IF v_new_stock < 0 THEN
    RAISE EXCEPTION 'Stock cannot become negative for "%": current %, change %',
      v_product.name, v_product.stock_quantity, p_change_amount;
  END IF;

  UPDATE public.products
  SET stock_quantity = v_new_stock
  WHERE id = p_product_id;

  INSERT INTO public.inventory_logs (
    product_id,
    change_amount,
    previous_stock,
    new_stock,
    reason,
    reference_id,
    created_by
  )
  VALUES (
    p_product_id,
    p_change_amount,
    v_product.stock_quantity,
    v_new_stock,
    p_reason,
    COALESCE(NULLIF(TRIM(COALESCE(p_note, '')), ''), 'Manual adjustment'),
    p_user_id
  )
  RETURNING * INTO v_log;

  RETURN jsonb_build_object(
    'product', (SELECT to_jsonb(p.*) FROM public.products p WHERE p.id = p_product_id),
    'log', to_jsonb(v_log.*)
  );
END;
$$;

-- 6C. Atomic Order Cancellation & Restock
CREATE OR REPLACE FUNCTION public.cancel_order_and_restock(
  p_order_id UUID,
  p_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order RECORD;
  v_item RECORD;
  v_product RECORD;
  v_new_stock INTEGER;
BEGIN
  SELECT *
  INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found: %', p_order_id;
  END IF;

  IF v_order.order_status = 'cancelled' THEN
    RAISE EXCEPTION 'Order % is already cancelled', v_order.order_number;
  END IF;

  UPDATE public.orders
  SET
    order_status = 'cancelled',
    payment_status = CASE WHEN payment_status = 'paid' THEN 'refunded' ELSE payment_status END
  WHERE id = p_order_id;

  FOR v_item IN
    SELECT product_id, SUM(quantity) AS quantity
    FROM public.order_items
    WHERE order_id = p_order_id AND product_id IS NOT NULL
    GROUP BY product_id
    ORDER BY product_id
  LOOP
    SELECT *
    INTO v_product
    FROM public.products
    WHERE id = v_item.product_id
    FOR UPDATE;

    IF FOUND THEN
      v_new_stock := v_product.stock_quantity + v_item.quantity;

      UPDATE public.products
      SET stock_quantity = v_new_stock
      WHERE id = v_product.id;

      INSERT INTO public.inventory_logs (
        product_id,
        change_amount,
        previous_stock,
        new_stock,
        reason,
        reference_id,
        created_by
      )
      VALUES (
        v_product.id,
        v_item.quantity,
        v_product.stock_quantity,
        v_new_stock,
        'order_cancelled',
        v_order.order_number,
        p_user_id
      );
    END IF;
  END LOOP;

  RETURN (
    SELECT to_jsonb(o.*)
    FROM public.orders o
    WHERE o.id = p_order_id
  );
END;
$$;

-- ============================================================================
-- 7. SUPABASE REALTIME & STORAGE BUCKET
-- ============================================================================

ALTER TABLE public.products REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'products'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.products;
  END IF;
END $$;

INSERT INTO storage.buckets (id, name, public)
VALUES ('product-images', 'product-images', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read product images" ON storage.objects;
CREATE POLICY "Public read product images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS "Admins manage product images" ON storage.objects;
CREATE POLICY "Admins manage product images"
  ON storage.objects FOR ALL
  USING (bucket_id = 'product-images' AND public.current_user_role() = 'admin');

-- ============================================================================
-- 8. SCHEMA PERMISSIONS
-- ============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated, service_role;
