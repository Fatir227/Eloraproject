import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { formatDate, formatINR } from '../utils/format';
import Breadcrumbs from '../components/Breadcrumbs';

const EMPTY_ADDRESS = {
  id: '',
  label: 'Home',
  fullName: '',
  phone: '',
  line1: '',
  line2: '',
  city: '',
  state: '',
  pincode: '',
  isDefault: false,
};

export default function AccountPage() {
  const {
    currentUser,
    userOrders,
    wishlistCount,
    login,
    register,
    logout,
    updateProfile,
    saveAddress,
    deleteAddress,
    setDefaultAddress,
  } = useStore();

  // Auth view state
  const [authMode, setAuthMode] = useState('login');
  const [authEmail, setAuthEmail] = useState('ananya@elarabypragati.in');
  const [authPassword, setAuthPassword] = useState('elara123');
  const [authName, setAuthName] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authError, setAuthError] = useState('');

  // Account tabs
  const [tab, setTab] = useState('orders');
  const [expandedOrderId, setExpandedOrderId] = useState(null);

  // Profile form
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');

  // Address form
  const [showAddrForm, setShowAddrForm] = useState(false);
  const [addrForm, setAddrForm] = useState(EMPTY_ADDRESS);
  const [addrError, setAddrError] = useState('');

  const handleAuthSubmit = (e) => {
    e.preventDefault();
    setAuthError('');
    if (authMode === 'login') {
      const res = login(authEmail, authPassword);
      if (!res.ok) setAuthError(res.message);
    } else {
      if (!authName.trim()) {
        setAuthError('Please enter your full name.');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authEmail.trim())) {
        setAuthError('Please enter a valid email address.');
        return;
      }
      if (authPassword.length < 6) {
        setAuthError('Password must be at least 6 characters.');
        return;
      }
      const res = register({
        name: authName,
        email: authEmail,
        phone: authPhone,
        password: authPassword,
      });
      if (!res.ok) setAuthError(res.message);
    }
  };

  const openTab = (nextTab) => {
    setTab(nextTab);
    if (nextTab === 'profile' && currentUser) {
      setProfileName(currentUser.name || '');
      setProfilePhone(currentUser.phone || '');
    }
  };

  const handleProfileSave = (e) => {
    e.preventDefault();
    if (!profileName.trim()) return;
    updateProfile({ name: profileName.trim(), phone: profilePhone.trim() });
  };

  const handleAddressSave = (e) => {
    e.preventDefault();
    if (
      !addrForm.fullName.trim() ||
      !addrForm.phone.trim() ||
      !addrForm.line1.trim() ||
      !addrForm.city.trim() ||
      !addrForm.state.trim() ||
      !/^\d{6}$/.test(addrForm.pincode.trim())
    ) {
      setAddrError('Please fill all required fields with a valid 6-digit PIN code.');
      return;
    }
    setAddrError('');
    saveAddress(addrForm);
    setShowAddrForm(false);
    setAddrForm(EMPTY_ADDRESS);
  };

  if (!currentUser) {
    return (
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-10 md:py-16">
        <Breadcrumbs items={[{ label: 'ACCOUNT' }]} />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
          {/* Login / Register Card */}
          <div className="bg-light-surface-container-lowest border border-light-outline-variant p-6 md:p-10">
            <span className="font-label text-label-sm uppercase text-light-secondary">
              ELARA ACCOUNT
            </span>
            <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface mt-1">
              {authMode === 'login' ? 'Sign in' : 'Create an account'}
            </h1>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-2">
              {authMode === 'login'
                ? 'Access your saved addresses, profile details, and order history.'
                : 'Join Elara by Pragati to manage addresses and track your mock orders.'}
            </p>

            <div className="flex border-b border-light-outline-variant my-6">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError('');
                }}
                className={`flex-1 pb-3 font-label text-label-sm uppercase transition-colors duration-state-change ${
                  authMode === 'login'
                    ? 'text-light-on-surface border-b-2 border-accent'
                    : 'text-light-on-surface-variant'
                }`}
              >
                SIGN IN
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAuthEmail('');
                  setAuthPassword('');
                  setAuthError('');
                }}
                className={`flex-1 pb-3 font-label text-label-sm uppercase transition-colors duration-state-change ${
                  authMode === 'register'
                    ? 'text-light-on-surface border-b-2 border-accent'
                    : 'text-light-on-surface-variant'
                }`}
              >
                REGISTER
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="flex flex-col gap-4">
              {authMode === 'register' && (
                <>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                      FULL NAME
                    </span>
                    <input
                      type="text"
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      placeholder="e.g. Priya Menon"
                      className="bg-light-surface border border-light-outline-variant rounded-none px-4 py-3 font-body text-body-md focus:border-light-primary focus:ring-0"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                      MOBILE NUMBER
                    </span>
                    <input
                      type="tel"
                      value={authPhone}
                      onChange={(e) => setAuthPhone(e.target.value)}
                      placeholder="10-digit number"
                      className="bg-light-surface border border-light-outline-variant rounded-none px-4 py-3 font-body text-body-md focus:border-light-primary focus:ring-0"
                    />
                  </label>
                </>
              )}

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                  EMAIL ADDRESS
                </span>
                <input
                  type="email"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="ananya@elarabypragati.in"
                  className="bg-light-surface border border-light-outline-variant rounded-none px-4 py-3 font-body text-body-md focus:border-light-primary focus:ring-0"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                  PASSWORD
                </span>
                <input
                  type="password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="bg-light-surface border border-light-outline-variant rounded-none px-4 py-3 font-body text-body-md focus:border-light-primary focus:ring-0"
                />
              </label>

              {authError && <p className="font-body text-body-sm text-light-error">{authError}</p>}

              <button
                type="submit"
                className="w-full py-4 mt-2 bg-light-primary text-light-on-primary font-label text-label-lg uppercase hover:bg-light-on-surface-variant transition-colors duration-state-change"
              >
                {authMode === 'login' ? 'SIGN IN' : 'CREATE ACCOUNT'}
              </button>
            </form>

            {authMode === 'login' && (
              <div className="mt-5 p-3 bg-light-surface-container border border-light-outline-variant font-body text-body-sm text-light-on-surface-variant">
                Demo credentials pre-filled:{' '}
                <span className="font-mono text-light-on-surface">ananya@elarabypragati.in</span> /{' '}
                <span className="font-mono text-light-on-surface">elara123</span>
              </div>
            )}
          </div>

          {/* Guest Orders Notice */}
          <div className="bg-light-surface-container border border-light-outline-variant p-6 md:p-10 flex flex-col gap-5">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Guest Order History
            </h2>
            {userOrders.length === 0 ? (
              <p className="font-body text-body-md text-light-on-surface-variant">
                Orders placed as a guest on this device appear here automatically. Sign in to view
                your full account history and saved addresses.
              </p>
            ) : (
              <ul className="divide-y divide-light-outline-variant">
                {userOrders.map((order) => (
                  <li key={order.id} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-mono text-body-sm text-light-on-surface">{order.id}</p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {formatDate(order.createdAt)} · {order.status}
                      </p>
                    </div>
                    <Link
                      to={`/order-confirmation/${order.id}`}
                      className="font-label text-label-sm uppercase text-light-secondary hover:underline"
                    >
                      {formatINR(order.total)} →
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link
              to="/wishlist"
              className="self-start px-5 py-2.5 border border-light-on-surface font-label text-label-sm uppercase text-light-on-surface hover:bg-light-primary hover:text-light-on-primary transition-colors duration-state-change"
            >
              VIEW WISHLIST ({wishlistCount})
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 md:py-12">
      <Breadcrumbs items={[{ label: 'ACCOUNT' }]} />

      <div className="border-b border-light-outline-variant pb-6 mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="font-label text-label-sm uppercase text-light-secondary">
            MEMBER ACCOUNT
          </span>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface mt-1">
            Hello, {currentUser.name.split(' ')[0]}
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
            {currentUser.email}
          </p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="self-start sm:self-auto px-6 py-2.5 border border-light-on-surface font-label text-label-sm uppercase text-light-on-surface hover:bg-light-primary hover:text-light-on-primary transition-colors duration-state-change"
        >
          SIGN OUT
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 mb-8">
        {[
          { id: 'orders', label: `ORDERS (${userOrders.length})` },
          { id: 'addresses', label: `ADDRESSES (${currentUser.addresses?.length || 0})` },
          { id: 'profile', label: 'PROFILE' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => openTab(item.id)}
            className={`px-5 py-2.5 rounded-full font-label text-label-sm uppercase transition-colors duration-state-change ${
              tab === item.id
                ? 'bg-light-primary text-light-on-primary border border-light-primary'
                : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:border-light-primary'
            }`}
          >
            {item.label}
          </button>
        ))}
        <Link
          to="/wishlist"
          className="px-5 py-2.5 rounded-full font-label text-label-sm uppercase bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors duration-state-change"
        >
          WISHLIST ({wishlistCount})
        </Link>
      </div>

      {/* Orders Tab */}
      {tab === 'orders' && (
        <div className="flex flex-col gap-4">
          {userOrders.length === 0 ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant p-12 text-center">
              <p className="font-title text-title-lg text-light-on-surface">No orders yet</p>
              <Link
                to="/shop"
                className="inline-block mt-4 px-7 py-3 bg-light-primary text-light-on-primary font-label text-label-sm uppercase"
              >
                SHOP NOW
              </Link>
            </div>
          ) : (
            userOrders.map((order) => {
              const isExpanded = expandedOrderId === order.id;
              return (
                <article
                  key={order.id}
                  className="bg-light-surface-container-lowest border border-light-outline-variant"
                >
                  <div className="p-5 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <span className="font-mono text-body-md font-bold text-light-on-surface">
                        {order.id}
                      </span>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {formatDate(order.createdAt)} · {order.items.reduce((s, i) => s + i.quantity, 0)}{' '}
                        items · {order.paymentLabel}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="px-3 py-1 rounded-full bg-light-surface-container font-label text-label-sm uppercase text-light-primary">
                        {order.status}
                      </span>
                      <span className="font-body font-bold text-body-lg text-light-on-surface tabular-nums">
                        {formatINR(order.total)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                        className="font-label text-label-sm uppercase text-light-secondary hover:underline"
                      >
                        {isExpanded ? 'HIDE' : 'DETAILS'}
                      </button>
                    </div>
                  </div>
                  {isExpanded && (
                    <div className="border-t border-light-outline-variant bg-light-surface-container-low p-5 flex flex-col gap-4">
                      <ul className="divide-y divide-light-outline-variant">
                        {order.items.map((item, idx) => (
                          <li key={`${order.id}-${idx}`} className="py-2 flex justify-between font-body text-body-sm">
                            <span>
                              <Link
                                to={`/product/${item.slug}`}
                                className="font-bold text-light-on-surface hover:text-light-secondary"
                              >
                                {item.name}
                              </Link>{' '}
                              <span className="text-light-on-surface-variant">
                                ({item.variantName}) × {item.quantity}
                              </span>
                            </span>
                            <span className="tabular-nums font-bold">
                              {formatINR(item.price * item.quantity)}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-light-outline-variant font-body text-body-sm">
                        <div>
                          <span className="font-label text-label-sm uppercase text-light-secondary block mb-1">
                            SHIPPED TO
                          </span>
                          {order.address.fullName}, {order.address.line1}, {order.address.city} —{' '}
                          {order.address.pincode}
                        </div>
                        <div className="sm:text-right">
                          <Link
                            to={`/order-confirmation/${order.id}`}
                            className="font-label text-label-sm uppercase text-light-primary hover:underline"
                          >
                            OPEN RECEIPT →
                          </Link>
                        </div>
                      </div>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}

      {/* Addresses Tab */}
      {tab === 'addresses' && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(currentUser.addresses || []).map((addr) => (
              <div
                key={addr.id}
                className="bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-sm uppercase text-light-secondary">
                    {addr.label} {addr.isDefault ? '· DEFAULT' : ''}
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setAddrForm(addr);
                        setShowAddrForm(true);
                      }}
                      className="font-label text-label-sm uppercase text-light-on-surface hover:text-light-secondary"
                    >
                      EDIT
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteAddress(addr.id)}
                      className="font-label text-label-sm uppercase text-light-error hover:underline"
                    >
                      DELETE
                    </button>
                  </div>
                </div>
                <p className="font-body font-bold text-body-md text-light-on-surface">
                  {addr.fullName}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {addr.line1}
                  {addr.line2 ? `, ${addr.line2}` : ''}
                  <br />
                  {addr.city}, {addr.state} — {addr.pincode}
                  <br />
                  Phone: {addr.phone}
                </p>
                {!addr.isDefault && (
                  <button
                    type="button"
                    onClick={() => setDefaultAddress(addr.id)}
                    className="self-start mt-2 font-label text-label-sm uppercase text-light-secondary hover:underline"
                  >
                    SET AS DEFAULT
                  </button>
                )}
              </div>
            ))}
          </div>

          {!showAddrForm ? (
            <button
              type="button"
              onClick={() => {
                setAddrForm({ ...EMPTY_ADDRESS, fullName: currentUser.name, phone: currentUser.phone || '' });
                setShowAddrForm(true);
              }}
              className="self-start px-6 py-3 border border-light-on-surface font-label text-label-sm uppercase text-light-on-surface hover:bg-light-primary hover:text-light-on-primary transition-colors duration-state-change"
            >
              + ADD NEW ADDRESS
            </button>
          ) : (
            <form
              onSubmit={handleAddressSave}
              className="max-w-2xl bg-light-surface-container border border-light-outline-variant p-6 flex flex-col gap-4"
            >
              <h3 className="font-headline text-headline-md text-light-on-surface">
                {addrForm.id ? 'Edit Address' : 'New Address'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                    LABEL
                  </span>
                  <input
                    type="text"
                    value={addrForm.label}
                    onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })}
                    placeholder="Home / Work"
                    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-none px-3 py-2.5 font-body text-body-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                    FULL NAME *
                  </span>
                  <input
                    type="text"
                    value={addrForm.fullName}
                    onChange={(e) => setAddrForm({ ...addrForm, fullName: e.target.value })}
                    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-none px-3 py-2.5 font-body text-body-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                    PHONE *
                  </span>
                  <input
                    type="tel"
                    value={addrForm.phone}
                    onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })}
                    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-none px-3 py-2.5 font-body text-body-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                    PIN CODE *
                  </span>
                  <input
                    type="text"
                    maxLength={6}
                    value={addrForm.pincode}
                    onChange={(e) =>
                      setAddrForm({ ...addrForm, pincode: e.target.value.replace(/\D/g, '') })
                    }
                    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-none px-3 py-2.5 font-body text-body-sm"
                  />
                </label>
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                    ADDRESS LINE 1 *
                  </span>
                  <input
                    type="text"
                    value={addrForm.line1}
                    onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })}
                    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-none px-3 py-2.5 font-body text-body-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                    CITY *
                  </span>
                  <input
                    type="text"
                    value={addrForm.city}
                    onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-none px-3 py-2.5 font-body text-body-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                    STATE *
                  </span>
                  <input
                    type="text"
                    value={addrForm.state}
                    onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })}
                    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-none px-3 py-2.5 font-body text-body-sm"
                  />
                </label>
              </div>
              <label className="inline-flex items-center gap-2 font-body text-body-sm">
                <input
                  type="checkbox"
                  checked={addrForm.isDefault}
                  onChange={(e) => setAddrForm({ ...addrForm, isDefault: e.target.checked })}
                  className="rounded-none border-light-outline text-light-primary focus:ring-accent"
                />
                Set as default shipping address
              </label>
              {addrError && <p className="font-body text-body-sm text-light-error">{addrError}</p>}
              <div className="flex gap-3">
                <button
                  type="submit"
                  className="px-6 py-3 bg-light-primary text-light-on-primary font-label text-label-sm uppercase"
                >
                  SAVE ADDRESS
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddrForm(false);
                    setAddrError('');
                  }}
                  className="px-6 py-3 border border-light-on-surface font-label text-label-sm uppercase"
                >
                  CANCEL
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Profile Tab */}
      {tab === 'profile' && (
        <form
          onSubmit={handleProfileSave}
          className="max-w-lg bg-light-surface-container-lowest border border-light-outline-variant p-6 md:p-8 flex flex-col gap-4"
        >
          <h2 className="font-headline text-headline-md text-light-on-surface">Profile Details</h2>
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
              FULL NAME
            </span>
            <input
              type="text"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="bg-light-surface border border-light-outline-variant rounded-none px-4 py-3 font-body text-body-md"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
              EMAIL (READ-ONLY)
            </span>
            <input
              type="email"
              value={currentUser.email}
              disabled
              className="bg-light-surface-container-low border border-light-outline-variant rounded-none px-4 py-3 font-body text-body-md text-light-on-surface-variant"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
              PHONE
            </span>
            <input
              type="tel"
              value={profilePhone}
              onChange={(e) => setProfilePhone(e.target.value)}
              className="bg-light-surface border border-light-outline-variant rounded-none px-4 py-3 font-body text-body-md"
            />
          </label>
          <button
            type="submit"
            className="self-start mt-2 px-7 py-3 bg-light-primary text-light-on-primary font-label text-label-sm uppercase hover:bg-light-on-surface-variant"
          >
            SAVE CHANGES
          </button>
        </form>
      )}
    </div>
  );
}
