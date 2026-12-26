import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import Header from '../components/Header';
import Footer from '../components/Footer';
import BagDrawer from '../components/BagDrawer';
import WishlistDrawer from '../components/WishlistDrawer';
import QuickViewModal from '../components/QuickViewModal';
import ToastContainer from '../components/ToastContainer';

export default function MainLayout() {
  const { pathname, search } = useLocation();
  const { setIsBagOpen, setIsWishlistOpen, setQuickViewProduct } = useStore();

  useEffect(() => {
    setIsBagOpen(false);
    setIsWishlistOpen(false);
    setQuickViewProduct(null);
  }, [pathname, setIsBagOpen, setIsWishlistOpen, setQuickViewProduct]);

  useEffect(() => {
    const params = new URLSearchParams(search);
    const scrollTarget = params.get('scroll');
    if (scrollTarget) {
      window.setTimeout(() => {
        const el = document.getElementById(scrollTarget);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [pathname, search]);

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface">
      <Header />
      <main id="top" className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <BagDrawer />
      <WishlistDrawer />
      <QuickViewModal />
      <ToastContainer />
    </div>
  );
}
