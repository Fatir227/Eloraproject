import { lazy, Suspense } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { StoreProvider } from './context/StoreContext';
import MainLayout from './layouts/MainLayout';
import HomePage from './pages/HomePage';
import ShopPage from './pages/ShopPage';
import ProductDetailPage from './pages/ProductDetailPage';
import CartPage from './pages/CartPage';
import WishlistPage from './pages/WishlistPage';
import CheckoutPage from './pages/CheckoutPage';
import OrderConfirmationPage from './pages/OrderConfirmationPage';
import AboutPage from './pages/AboutPage';
import PolicyPage from './pages/PolicyPage';
import UserAuthPage from './pages/UserAuthPage';
import AccountPage from './pages/AccountPage';

const AdminApp = lazy(() => import('./admin/AdminApp'));

export default function App() {
  return (
    <StoreProvider>
      <HashRouter>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <Suspense
                fallback={
                  <div className="flex min-h-screen items-center justify-center bg-[#FAF5EB] text-xs uppercase tracking-widest text-[#6E553D]">
                    Loading…
                  </div>
                }
              >
                <AdminApp />
              </Suspense>
            }
          />
          <Route element={<MainLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/shop" element={<ShopPage />} />
            <Route path="/shop/:category" element={<ShopPage />} />
            <Route path="/product/:slug" element={<ProductDetailPage />} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/wishlist" element={<WishlistPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/order-confirmation/:orderId" element={<OrderConfirmationPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/policies" element={<PolicyPage />} />
            <Route path="/policies/:type" element={<PolicyPage />} />
            <Route path="/login" element={<UserAuthPage mode="login" />} />
            <Route path="/account" element={<AccountPage />} />
            <Route path="/register" element={<UserAuthPage mode="register" />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </HashRouter>
    </StoreProvider>
  );
}
