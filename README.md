# OmniShop — Unified Omnichannel E-Commerce, Inventory & Offline POS Billing System

A production-ready monorepo combining an **Online E-Commerce Storefront**, an **Offline POS & Fast Billing Terminal**, a **Centralized Real-Time Inventory System**, and an **Admin Dashboard** backed by **Supabase (PostgreSQL, Auth, Storage, Realtime)** and **Node.js / Express**.

---

## Monorepo Structure

```text
├── client/          # React (Vite) + Tailwind CSS + Supabase JS + Lucide Icons
├── server/          # Node.js + Express API + Supabase Admin Client (JWT RBAC)
├── supabase/        # PostgreSQL schema.sql (tables, RLS, Realtime, RPCs) & seed.sql
└── package.json     # Root helper scripts
```

---

## 1. Supabase Setup

1. Create a new project in [Supabase](https://supabase.com).
2. Open the **SQL Editor** in your Supabase Dashboard and run:
   - First: [`supabase/schema.sql`](supabase/schema.sql) (creates tables, indexes, triggers, RLS policies, Realtime publication on `products`, `product-images` Storage bucket, and atomic RPC functions `process_order_transaction`, `adjust_inventory_stock`, `cancel_order_and_restock`).
   - Second: [`supabase/seed.sql`](supabase/seed.sql) (inserts 5 sample categories and 10 sample products).
3. In **Project Settings → API**, copy:
   - Project URL (`SUPABASE_URL`)
   - `anon` public key (`VITE_SUPABASE_ANON_KEY`)
   - `service_role` secret key (`SUPABASE_SERVICE_ROLE_KEY`)

---

## 2. Environment Configuration

Create `.env` files from the provided examples:

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Fill in your Supabase credentials in `server/.env` and `client/.env`.

---

## 3. Install & Run

From the repository root:

```bash
npm run install:all
```

Start the Express backend (`http://localhost:5000`) and Vite frontend (`http://localhost:5173`) in separate terminals:

```bash
# Terminal 1 — Backend API
npm run dev:server

# Terminal 2 — React Frontend
npm run dev:client
```

---

## 4. Promote Your First Admin User

1. Register a new account via the storefront (`/register`).
2. In the **Supabase SQL Editor**, promote that user to `admin` (or `staff` for POS-only access):

```sql
UPDATE public.profiles
SET role = 'admin'
WHERE email = 'your-admin-email@example.com';
```

3. Refresh the browser — **POS Terminal** (`/pos`) and **Admin** (`/admin`) links will appear in the navigation bar.

---

## Key Features Implemented

- **Atomic Concurrency-Safe Checkout**: Both `/api/orders/online` and `/api/orders/pos` invoke `process_order_transaction(...)` using `SELECT ... FOR UPDATE` row locking in deterministic UUID order to prevent overselling and deadlocks.
- **Real-Time Cross-Channel Sync**: Supabase Realtime (`postgres_changes` on `public.products`) updates stock badges on the Storefront, POS grid, and Admin Inventory table without page reloads.
- **Print-Ready Invoices**: `@media print` CSS supports both **A4 Invoices** and **80mm Thermal Receipts** from POS Billing, Customer Order History, and Admin Orders.
- **Automatic Restock on Cancellation**: Cancelling an order in `/admin/orders` calls `cancel_order_and_restock(...)` to atomically return items to stock and record an `order_cancelled` audit log entry.
