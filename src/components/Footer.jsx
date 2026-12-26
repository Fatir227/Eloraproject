import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';

export default function Footer() {
  const location = useLocation();
  const navigate = useNavigate();
  const { showToast } = useStore();

  const handleSection = (sectionId) => {
    if (location.pathname !== '/') {
      navigate(`/?scroll=${sectionId}`);
      return;
    }
    const el = document.getElementById(sectionId);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSocial = (platform) => {
    showToast(`Opening @elarabypragati.in on ${platform} (demo link).`);
  };

  return (
    <footer className="bg-light-inverse-surface text-light-inverse-on-surface mt-auto">
      {/* Desktop Footer */}
      <div className="hidden md:block">
        <div className="max-w-7xl mx-auto px-8 py-16 grid grid-cols-4 gap-12">
          <div className="flex flex-col gap-4">
            <Link to="/" className="font-display text-headline-md text-light-inverse-on-surface">
              Elara <em className="italic text-light-inverse-primary">by Pragati</em>
            </Link>
            <p className="font-body text-body-md text-light-inverse-on-surface">
              A touch of grace in every piece.
              <br />
              elarabypragati.in
            </p>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                aria-label="Facebook"
                onClick={() => handleSocial('Facebook')}
                className="w-10 h-10 rounded-full border border-light-outline flex items-center justify-center text-light-inverse-on-surface hover:border-light-inverse-primary transition-colors duration-state-change"
              >
                <span className="font-body text-body-sm">f</span>
              </button>
              <button
                type="button"
                aria-label="Instagram"
                onClick={() => handleSocial('Instagram')}
                className="w-10 h-10 rounded-full border border-light-outline flex items-center justify-center text-light-inverse-on-surface hover:border-light-inverse-primary transition-colors duration-state-change"
              >
                <span className="material-symbols-outlined text-body-md">photo_camera</span>
              </button>
              <button
                type="button"
                aria-label="WhatsApp"
                onClick={() => handleSocial('WhatsApp')}
                className="w-10 h-10 rounded-full border border-light-outline flex items-center justify-center text-light-inverse-on-surface hover:border-light-inverse-primary transition-colors duration-state-change"
              >
                <span className="material-symbols-outlined text-body-md">chat</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <h3 className="font-label text-label-md uppercase text-light-inverse-primary mb-2">
              SHOP
            </h3>
            <Link to="/shop/necklace" className="font-body text-body-md text-light-inverse-on-surface hover:text-light-inverse-primary transition-colors duration-state-change">
              Necklaces
            </Link>
            <Link to="/shop/earrings" className="font-body text-body-md text-light-inverse-on-surface hover:text-light-inverse-primary transition-colors duration-state-change">
              Earrings
            </Link>
            <Link to="/shop/hair" className="font-body text-body-md text-light-inverse-on-surface hover:text-light-inverse-primary transition-colors duration-state-change">
              Hair Accessories
            </Link>
            <Link to="/shop/bracelets" className="font-body text-body-md text-light-inverse-on-surface hover:text-light-inverse-primary transition-colors duration-state-change">
              Bracelets
            </Link>
          </div>

          <div className="flex flex-col gap-3">
            <h3 className="font-label text-label-md uppercase text-light-inverse-primary mb-2">
              POLICIES
            </h3>
            <Link to="/policies/privacy" className="font-body text-body-md text-light-inverse-on-surface hover:text-light-inverse-primary transition-colors duration-state-change">
              Privacy Policy
            </Link>
            <Link to="/policies/shipping" className="font-body text-body-md text-light-inverse-on-surface hover:text-light-inverse-primary transition-colors duration-state-change">
              Shipping Policy
            </Link>
            <Link to="/policies/returns" className="font-body text-body-md text-light-inverse-on-surface hover:text-light-inverse-primary transition-colors duration-state-change">
              Return &amp; Refund Policy
            </Link>
          </div>

          <div className="flex flex-col gap-3">
            <h3 className="font-label text-label-md uppercase text-light-inverse-primary mb-2">
              COMPANY
            </h3>
            <button type="button" onClick={() => handleSection('about')} className="text-left font-body text-body-md text-light-inverse-on-surface hover:text-light-inverse-primary transition-colors duration-state-change">
              About Us
            </button>
            <Link to="/policies/contact" className="font-body text-body-md text-light-inverse-on-surface hover:text-light-inverse-primary transition-colors duration-state-change">
              Contact Us
            </Link>
            <button type="button" onClick={() => handleSection('reviews')} className="text-left font-body text-body-md text-light-inverse-on-surface hover:text-light-inverse-primary transition-colors duration-state-change">
              Reviews
            </button>
            <button type="button" onClick={() => handleSection('seasonal-edits')} className="text-left font-body text-body-md text-light-inverse-on-surface hover:text-light-inverse-primary transition-colors duration-state-change">
              Seasonal Edits
            </button>
          </div>
        </div>

        <div className="border-t border-light-outline">
          <div className="max-w-7xl mx-auto px-8 py-6 flex items-center justify-between gap-4">
            <span className="font-body text-body-sm text-light-inverse-on-surface">
              © 2026 Elara by Pragati · elarabypragati.in
            </span>
            <span className="font-body text-body-sm text-light-inverse-on-surface">
              Demo front-end — sample products, prices, reviews &amp; policy text.
            </span>
          </div>
        </div>
      </div>

      {/* Mobile Footer */}
      <div className="md:hidden px-5 py-10 flex flex-col gap-8">
        <div className="flex flex-col gap-2">
          <Link to="/" className="font-display text-headline-md text-light-inverse-on-surface">
            Elara <em className="italic text-light-inverse-primary">by Pragati</em>
          </Link>
          <p className="font-body text-body-sm text-light-inverse-on-surface">
            A touch of grace in every piece · elarabypragati.in
          </p>
        </div>

        <div className="grid grid-cols-2 gap-6">
          <div className="flex flex-col gap-2">
            <h3 className="font-label text-label-sm uppercase text-light-inverse-primary">SHOP</h3>
            <Link to="/shop/necklace" className="font-body text-body-sm text-light-inverse-on-surface">
              Necklaces
            </Link>
            <Link to="/shop/earrings" className="font-body text-body-sm text-light-inverse-on-surface">
              Earrings
            </Link>
            <Link to="/shop/hair" className="font-body text-body-sm text-light-inverse-on-surface">
              Hair Accessories
            </Link>
            <Link to="/shop/bracelets" className="font-body text-body-sm text-light-inverse-on-surface">
              Bracelets
            </Link>
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="font-label text-label-sm uppercase text-light-inverse-primary">
              POLICIES
            </h3>
            <Link to="/policies/privacy" className="font-body text-body-sm text-light-inverse-on-surface">
              Privacy Policy
            </Link>
            <Link to="/policies/shipping" className="font-body text-body-sm text-light-inverse-on-surface">
              Shipping Policy
            </Link>
            <Link to="/policies/returns" className="font-body text-body-sm text-light-inverse-on-surface">
              Return &amp; Refund
            </Link>
          </div>
        </div>

        <div className="border-t border-light-outline pt-4">
          <span className="font-body text-body-sm text-light-inverse-on-surface">
            © 2026 Elara by Pragati · elarabypragati.in
          </span>
        </div>
      </div>
    </footer>
  );
}
