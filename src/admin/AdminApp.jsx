import { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { apiFetch, getToken, setToken } from './api';
import AdminLayout from './AdminLayout';
import LoginPage from './pages/LoginPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import DashboardPage from './pages/DashboardPage';
import ProductsPage from './pages/ProductsPage';
import InventoryPage from './pages/InventoryPage';
import CouponsPage from './pages/CouponsPage';
import ReviewsPage from './pages/ReviewsPage';
import ContentPage from './pages/ContentPage';
import SettingsPage from './pages/SettingsPage';

export default function AdminApp() {
  const [admin, setAdmin] = useState(null);
  const [checking, setChecking] = useState(() => Boolean(getToken()));

  useEffect(() => {
    if (!getToken()) {
      setChecking(false);
      return;
    }
    apiFetch('/api/admin/me')
      .then((res) => setAdmin(res.admin))
      .catch(() => {
        setToken('');
        setAdmin(null);
      })
      .finally(() => setChecking(false));
  }, []);

  const handleLogout = () => {
    setToken('');
    setAdmin(null);
  };

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF5EB] text-xs uppercase tracking-widest text-[#6E553D]">
        Loading…
      </div>
    );
  }

  return (
    <Routes>
      <Route path="login"
        element={admin ? <Navigate to="/admin/dashboard" replace /> : <LoginPage onLogin={setAdmin} />}
      />
      <Route path="reset-password" element={<ResetPasswordPage />} />
      <Route
        element={admin ? <AdminLayout admin={admin} onLogout={handleLogout} /> : <Navigate to="/admin/login" replace />}
      >
        <Route index element={<Navigate to="/admin/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="products" element={<ProductsPage />} />
        <Route path="inventory" element={<InventoryPage />} />
        <Route path="coupons" element={<CouponsPage />} />
        <Route path="reviews" element={<ReviewsPage />} />
        <Route path="content" element={<ContentPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
      </Route>
    </Routes>
  );
}
