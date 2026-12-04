import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { ToastProvider } from './components/Toast';
import { Navbar } from './components/Navbar';
import { CartDrawer } from './components/CartDrawer';
import { ProtectedRoute } from './components/ProtectedRoute';
import { HomePage } from './pages/HomePage';
import { AuthPage } from './pages/AuthPage';
import { OrdersPage } from './pages/OrdersPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';

function AppShell() {
  const [menuRefreshSignal, setMenuRefreshSignal] = useState(0);
  const bumpMenus = () => setMenuRefreshSignal((n) => n + 1);

  return (
    <div className="min-h-screen bg-[#111214] text-[#F5F2EB] flex flex-col">
      <Navbar />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<HomePage refreshSignal={menuRefreshSignal} />} />
          <Route path="/menu" element={<HomePage refreshSignal={menuRefreshSignal} />} />
          <Route path="/login" element={<AuthPage />} />
          <Route path="/register" element={<AuthPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/panduan" element={<Navigate to="/" replace />} />

          {/* Rute Khusus Admin - Diblokir jika belum login atau role bukan 'admin' */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute requiredRole="admin">
                <AdminDashboardPage onMenuMutated={bumpMenus} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/menus"
            element={
              <ProtectedRoute requiredRole="admin">
                <AdminDashboardPage onMenuMutated={bumpMenus} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/orders"
            element={
              <ProtectedRoute requiredRole="admin">
                <AdminDashboardPage onMenuMutated={bumpMenus} />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <CartDrawer onOrderSuccess={bumpMenus} />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <AppShell />
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
