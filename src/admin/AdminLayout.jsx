import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';

const LINKS = [
  { to: '/admin/dashboard', label: 'Dashboard' },
  { to: '/admin/orders', label: 'Orders' },
  { to: '/admin/products', label: 'Products' },
  { to: '/admin/inventory', label: 'Inventory' },
  { to: '/admin/coupons', label: 'Coupons' },
  { to: '/admin/reviews', label: 'Reviews' },
  { to: '/admin/content', label: 'Content' },
  { to: '/admin/settings', label: 'Change Password' },
];

export default function AdminLayout({ admin, onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = () => {
    onLogout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-screen bg-[#FAF5EB] text-[#432A15] font-body">
      {/* Desktop Sidebar */}
      <aside className="hidden w-56 shrink-0 flex-col border-r border-[#E4D5BE] bg-[#FFFDF9] md:flex">
        <div className="border-b border-[#E4D5BE] px-5 py-5">
          <p className="font-display text-2xl font-semibold tracking-[0.12em]">ELARA</p>
          <p className="text-[11px] uppercase tracking-[1.6px] text-[#6E553D]">Admin</p>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) =>
                `block rounded px-3 py-2 text-sm transition-colors ${
                  isActive
                    ? 'bg-[#432A15] text-white font-semibold'
                    : 'text-[#432A15] hover:bg-[#F2E4CE]'
                }`
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-[#E4D5BE] p-3 text-xs">
          {admin?.demo && (
            <p className="mx-2 mb-1.5 inline-block rounded bg-[#F2E4CE] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#7C571B]">
              Demo Mode
            </p>
          )}
          <p className="truncate px-2 pb-2 text-[#6E553D]">{admin?.email}</p>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full rounded border border-[#E4D5BE] px-3 py-1.5 text-left font-semibold text-[#963A2A] hover:bg-[#FBECE9]"
          >
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-[#E4D5BE] bg-[#FFFDF9] px-4 py-3 sm:px-8">
          <div className="flex items-center gap-3 md:hidden">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="rounded border border-[#E4D5BE] px-3 py-1 text-xs font-bold"
            >
              {menuOpen ? 'Close' : 'Menu'}
            </button>
            <span className="font-display text-xl font-semibold tracking-[0.1em]">ELARA Admin</span>
          </div>
          <Link
            to="/shop"
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto inline-flex items-center gap-1.5 rounded border border-[#E4D5BE] bg-white px-3.5 py-1.5 text-xs font-bold uppercase tracking-[1.2px] text-[#432A15] transition-colors hover:border-[#A67C3D] hover:bg-[#F2E4CE]"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">storefront</span>
            Shop Preview
          </Link>
        </header>
        {menuOpen && (
          <nav className="space-y-1 border-b border-[#E4D5BE] bg-[#FFFDF9] p-3 md:hidden">
            {LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) =>
                  `block rounded px-3 py-2 text-sm ${
                    isActive ? 'bg-[#432A15] text-white font-semibold' : 'text-[#432A15]'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
            <button
              type="button"
              onClick={handleLogout}
              className="mt-2 w-full rounded border border-[#E4D5BE] px-3 py-2 text-left text-sm font-semibold text-[#963A2A]"
            >
              Sign out
            </button>
          </nav>
        )}

        <main className="mx-auto w-full max-w-5xl flex-1 p-5 sm:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
