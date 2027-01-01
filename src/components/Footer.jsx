import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';

const FACEBOOK_URL = 'https://www.facebook.com/share/1FXstVd4NN/?mibextid=wwXIfr';
const INSTAGRAM_URL = 'https://www.instagram.com/elarabypragati.in?jplx=aHZ5M2ZjZ2w3c3Nu';

function WhatsAppIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.79 14.01c-.24.68-1.4 1.3-1.93 1.38-.5.08-1.13.11-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.37-.14-.2-1.18-1.57-1.18-2.99 0-1.42.74-2.12 1.01-2.41.27-.29.58-.36.77-.36.19 0 .39 0 .56.01.18.01.42-.07.65.49.24.58.82 2 .89 2.14.07.15.12.32.02.51-.1.2-.14.32-.29.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.29.76 1.25 1.63 2.02 1.12.99 2.06 1.3 2.35 1.45.29.15.46.12.63-.07.17-.2.73-.85.92-1.14.19-.29.39-.24.65-.15.27.1 1.69.8 1.98.94.29.15.48.22.55.34.07.12.07.7-.17 1.38z" />
    </svg>
  );
}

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
        <div className="max-w-7xl mx-auto px-8 py-16 grid grid-cols-3 gap-12">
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
              <a
                href={FACEBOOK_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
                className="w-10 h-10 rounded-full border border-light-outline flex items-center justify-center text-light-inverse-on-surface hover:border-light-inverse-primary transition-colors duration-state-change"
              >
                <span className="font-body text-body-sm font-bold">f</span>
              </a>
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="w-10 h-10 rounded-full border border-light-outline flex items-center justify-center text-light-inverse-on-surface hover:border-light-inverse-primary transition-colors duration-state-change"
              >
                <span className="material-symbols-outlined text-body-md">photo_camera</span>
              </a>
              <button
                type="button"
                aria-label="WhatsApp"
                onClick={() => handleSocial('WhatsApp')}
                className="w-10 h-10 rounded-full border border-light-outline flex items-center justify-center text-light-inverse-on-surface hover:border-light-inverse-primary transition-colors duration-state-change"
              >
                <WhatsAppIcon className="w-4 h-4" />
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
              COMPANY
            </h3>
            <Link to="/about" className="font-body text-body-md text-light-inverse-on-surface hover:text-light-inverse-primary transition-colors duration-state-change">
              About Us
            </Link>
            <Link to="/policies" className="font-body text-body-md text-light-inverse-on-surface hover:text-light-inverse-primary transition-colors duration-state-change">
              Policies
            </Link>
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
          <div className="flex items-center gap-3 pt-2">
            <a
              href={FACEBOOK_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Facebook"
              className="w-9 h-9 rounded-full border border-light-outline flex items-center justify-center text-light-inverse-on-surface hover:border-light-inverse-primary transition-colors duration-state-change"
            >
              <span className="font-body text-body-sm font-bold">f</span>
            </a>
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
              className="w-9 h-9 rounded-full border border-light-outline flex items-center justify-center text-light-inverse-on-surface hover:border-light-inverse-primary transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-body-md">photo_camera</span>
            </a>
            <button
              type="button"
              aria-label="WhatsApp"
              onClick={() => handleSocial('WhatsApp')}
              className="w-9 h-9 rounded-full border border-light-outline flex items-center justify-center text-light-inverse-on-surface hover:border-light-inverse-primary transition-colors duration-state-change"
            >
              <WhatsAppIcon className="w-4 h-4" />
            </button>
          </div>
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
              COMPANY
            </h3>
            <Link to="/about" className="font-body text-body-sm text-light-inverse-on-surface">
              About Us
            </Link>
            <Link to="/policies" className="font-body text-body-sm text-light-inverse-on-surface">
              Policies
            </Link>
            <Link to="/policies/contact" className="font-body text-body-sm text-light-inverse-on-surface">
              Contact Us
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
