import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { InventoryProvider } from './context/InventoryContext';
import { CartProvider } from './context/CartContext';

import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';

import StorefrontPage from './pages/StorefrontPage';
import ProductDetailPage from './pages/ProductDetailPage';
import CartPage from './pages/CartPage';
import CheckoutPage from './pages/CheckoutPage';
import MyOrdersPage from './pages/MyOrdersPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import AccountPage from './pages/AccountPage';
import PosTerminalPage from './pages/PosTerminalPage';
import OnlineOrdersPage from './pages/OnlineOrdersPage';

import AdminLayout from './pages/admin/AdminLayout';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import AdminInventoryPage from './pages/admin/AdminInventoryPage';
import AdminInventoryLogsPage from './pages/admin/AdminInventoryLogsPage';
import AdminOrdersPage from './pages/admin/AdminOrdersPage';

import InventoryLayout from './pages/inventory/InventoryLayout';
import InventoryLowStockPage from './pages/inventory/InventoryLowStockPage';
import InventoryCategoriesPage from './pages/inventory/InventoryCategoriesPage';
import InventoryValuationPage from './pages/inventory/InventoryValuationPage';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <InventoryProvider>
          <CartProvider>
            <div className="min-h-screen bg-slate-50 text-slate-900">
              <Navbar />
              <Routes>
                {/* Public Storefront & Auth */}
                <Route path="/" element={<StorefrontPage />} />
                <Route path="/product/:id" element={<ProductDetailPage />} />
                <Route path="/cart" element={<CartPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />

                {/* Customer Protected Routes */}
                <Route
                  path="/checkout"
                  element={
                    <ProtectedRoute>
                      <CheckoutPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/my-orders"
                  element={
                    <ProtectedRoute>
                      <MyOrdersPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/account"
                  element={
                    <ProtectedRoute>
                      <AccountPage />
                    </ProtectedRoute>
                  }
                />

                {/* Staff / Admin POS & Online Orders Routes */}
                <Route
                  path="/pos"
                  element={
                    <ProtectedRoute allowedRoles={['staff', 'admin']}>
                      <PosTerminalPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/online-orders"
                  element={
                    <ProtectedRoute allowedRoles={['staff', 'admin']}>
                      <OnlineOrdersPage />
                    </ProtectedRoute>
                  }
                />

                {/* Dedicated Inventory Workspace Routes */}
                <Route
                  path="/inventory"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <InventoryLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<AdminInventoryPage />} />
                  <Route path="low-stock" element={<InventoryLowStockPage />} />
                  <Route path="categories" element={<InventoryCategoriesPage />} />
                  <Route path="valuation" element={<InventoryValuationPage />} />
                  <Route path="logs" element={<AdminInventoryLogsPage />} />
                </Route>

                {/* Admin Panel Routes */}
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<AdminDashboardPage />} />
                  <Route path="inventory" element={<AdminInventoryPage />} />
                  <Route path="inventory/logs" element={<AdminInventoryLogsPage />} />
                  <Route path="orders" element={<AdminOrdersPage />} />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </div>
          </CartProvider>
        </InventoryProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
