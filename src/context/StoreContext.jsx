import { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { PRODUCTS } from '../data/products';
import { INITIAL_REVIEWS } from '../data/reviews';
import { SHIPPING_OPTIONS, calculateShippingCost, evaluateCoupon } from '../data/coupons';
import { readStorage, writeStorage } from '../utils/format';
import {
  clearUserSession,
  getUser,
  getUserToken,
  normalizeApiProduct,
  saveUserSession,
  storefrontFetch,
} from '../utils/api';

const StoreContext = createContext(null);

const STORAGE_KEYS = {
  cart: 'elara_cart_v1',
  wishlist: 'elara_wishlist_v1',
  reviews: 'elara_reviews_v1',
  coupon: 'elara_coupon_v2',
  shipping: 'elara_shipping_v1',
  orders: 'elara_orders_v2',
  checkoutDraft: 'elara_checkout_draft_v1',
};

const EMPTY_DRAFT = {
  fullName: '',
  email: '',
  phone: '',
  line1: '',
  line2: '',
  city: '',
  state: '',
  pincode: '',
  paymentMethod: 'upi',
  giftNote: '',
};

export function StoreProvider({ children }) {
  const [products, setProducts] = useState(PRODUCTS);
  const [cart, setCart] = useState(() => readStorage(STORAGE_KEYS.cart, []));
  const [wishlist, setWishlist] = useState(() => readStorage(STORAGE_KEYS.wishlist, []));
  const [reviews, setReviews] = useState(() => readStorage(STORAGE_KEYS.reviews, INITIAL_REVIEWS));
  const [appliedCoupon, setAppliedCoupon] = useState(() => readStorage(STORAGE_KEYS.coupon, null));
  const [shippingMethod, setShippingMethod] = useState(() => {
    const stored = readStorage(STORAGE_KEYS.shipping, 'standard');
    return SHIPPING_OPTIONS.some((s) => s.id === stored) ? stored : 'standard';
  });
  const [currentUser, setCurrentUser] = useState(() => getUser());
  const [remoteOrders, setRemoteOrders] = useState([]);
  const [localOrders, setLocalOrders] = useState(() => readStorage(STORAGE_KEYS.orders, []));
  const [checkoutDraft, setCheckoutDraft] = useState(() => readStorage(STORAGE_KEYS.checkoutDraft, EMPTY_DRAFT));

  // UI overlays
  const [isBagOpen, setIsBagOpen] = useState(false);
  const [isWishlistOpen, setIsWishlistOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState(null);
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, tone = 'default') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Hydrate products and approved reviews from the backend API (bundled data stays as an offline fallback).
  useEffect(() => {
    let active = true;
    storefrontFetch('/api/products')
      .then((res) => {
        if (active && Array.isArray(res?.products) && res.products.length > 0) {
          setProducts(res.products.map(normalizeApiProduct));
        }
      })
      .catch(() => {});
    storefrontFetch('/api/reviews')
      .then((res) => {
        if (active && Array.isArray(res?.reviews)) {
          setReviews(
            res.reviews.map((r) => ({
              id: `rev-${r.id}`,
              name: r.name,
              city: '',
              rating: r.rating,
              text: r.text,
              productId: r.product_id,
              isSample: false,
              createdAt: r.created_at,
            }))
          );
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Persist local slices (cart, wishlist and guest order receipts live on the device)
  useEffect(() => writeStorage(STORAGE_KEYS.cart, cart), [cart]);
  useEffect(() => writeStorage(STORAGE_KEYS.wishlist, wishlist), [wishlist]);
  useEffect(() => writeStorage(STORAGE_KEYS.reviews, reviews), [reviews]);
  useEffect(() => writeStorage(STORAGE_KEYS.coupon, appliedCoupon), [appliedCoupon]);
  useEffect(() => writeStorage(STORAGE_KEYS.shipping, shippingMethod), [shippingMethod]);
  useEffect(() => writeStorage(STORAGE_KEYS.orders, localOrders), [localOrders]);
  useEffect(() => writeStorage(STORAGE_KEYS.checkoutDraft, checkoutDraft), [checkoutDraft]);

  // Keep the session in sync with the backend token stored on the device.
  useEffect(() => {
    let active = true;
    const hydrate = async () => {
      if (!getUserToken()) return;
      try {
        const res = await storefrontFetch('/api/users/me');
        if (active && res?.user) {
          saveUserSession(null, res.user);
          setCurrentUser(res.user);
        }
      } catch (err) {
        if (err?.status === 401) {
          clearUserSession();
          setCurrentUser(null);
        }
      }
    };
    hydrate();
    const onSession = () => setCurrentUser(getUser());
    window.addEventListener('elara:session', onSession);
    window.addEventListener('storage', onSession);
    return () => {
      active = false;
      window.removeEventListener('elara:session', onSession);
      window.removeEventListener('storage', onSession);
    };
  }, []);

  // Customer order history from MySQL for the signed-in user.
  useEffect(() => {
    if (!currentUser?.id || !getUserToken()) {
      setRemoteOrders([]);
      return undefined;
    }
    let active = true;
    storefrontFetch('/api/users/orders')
      .then((res) => {
        if (active && Array.isArray(res?.orders)) setRemoteOrders(res.orders);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentUser?.id]);

  // Wishlist from MySQL for the signed-in user (merged with the device list).
  useEffect(() => {
    if (!currentUser?.id || !getUserToken()) return undefined;
    let active = true;
    storefrontFetch('/api/users/wishlist')
      .then((res) => {
        if (active && Array.isArray(res?.wishlist)) {
          setWishlist((prev) => Array.from(new Set([...res.wishlist, ...prev])));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentUser?.id]);

  // Cart derived details
  const cartItems = useMemo(() => {
    return cart
      .map((entry) => {
        const product = products.find((p) => p.id === entry.productId || String(p.dbId) === String(entry.productId));
        if (!product) return null;
        const variant = product.variants.find((v) => v.id === entry.variantId) || product.variants[0];
        const unitPrice = product.price + (variant?.priceDelta || 0);
        const unitMrp = product.mrp + (variant?.priceDelta || 0);
        const maxStock = variant?.stock ?? product.stock;
        return {
          ...entry,
          productId: product.id,
          key: `${product.id}::${variant.id}`,
          product,
          variant,
          unitPrice,
          unitMrp,
          lineTotal: unitPrice * entry.quantity,
          maxStock,
        };
      })
      .filter(Boolean);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart, products]);

  const bagCount = useMemo(() => cartItems.reduce((sum, item) => sum + item.quantity, 0), [cartItems]);
  const subtotal = useMemo(() => cartItems.reduce((sum, item) => sum + item.lineTotal, 0), [cartItems]);

  // Re-check an applied coupon when the bag subtotal changes.
  useEffect(() => {
    if (!appliedCoupon?.code) return undefined;
    let active = true;
    storefrontFetch('/api/coupons/validate', { method: 'POST', body: { code: appliedCoupon.code, subtotal } })
      .then((res) => {
        if (active && res?.valid) {
          setAppliedCoupon({ code: res.coupon?.code || appliedCoupon.code, discount: res.discount });
        }
      })
      .catch((err) => {
        if (active && err?.status) {
          setAppliedCoupon(null);
          showToast(err.message, 'error');
        }
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtotal, appliedCoupon?.code]);

  const couponState = useMemo(() => {
    if (!appliedCoupon?.code) return { valid: false, coupon: null, discount: 0, message: '' };
    return {
      valid: true,
      coupon: { code: appliedCoupon.code },
      discount: Number(appliedCoupon.discount) || 0,
      message: `${appliedCoupon.code} applied.`,
    };
  }, [appliedCoupon]);

  const couponDiscount = couponState.valid ? couponState.discount : 0;
  const subtotalAfterDiscount = Math.max(0, subtotal - couponDiscount);
  const shippingCost = useMemo(
    () => calculateShippingCost(shippingMethod, subtotalAfterDiscount),
    [shippingMethod, subtotalAfterDiscount]
  );
  const total = subtotalAfterDiscount + shippingCost;

  const addToCart = useCallback(
    (productId, variantId = null, quantity = 1, { silent = false, openDrawer = false } = {}) => {
      const product = products.find((p) => p.id === productId || String(p.dbId) === String(productId));
      if (!product) return false;
      const resolvedVariant =
        product.variants.find((v) => v.id === variantId) ||
        product.variants.find((v) => v.stock > 0) ||
        product.variants[0];
      if (!resolvedVariant || resolvedVariant.stock <= 0) {
        showToast('This option is currently out of stock.', 'error');
        return false;
      }

      setCart((prev) => {
        const idx = prev.findIndex((i) => i.productId === product.id && i.variantId === resolvedVariant.id);
        if (idx >= 0) {
          const next = [...prev];
          const updatedQty = Math.min(resolvedVariant.stock, next[idx].quantity + quantity);
          next[idx] = { ...next[idx], quantity: updatedQty };
          return next;
        }
        return [
          ...prev,
          {
            productId: product.id,
            variantId: resolvedVariant.id,
            quantity: Math.min(resolvedVariant.stock, Math.max(1, quantity)),
          },
        ];
      });

      if (!silent) showToast(`Added ${product.shortName || product.name} to your bag.`);
      if (openDrawer) setIsBagOpen(true);
      return true;
    },
    [products, showToast]
  );

  const updateCartQuantity = useCallback(
    (productId, variantId, quantity) => {
      setCart((prev) => {
        if (quantity <= 0) {
          return prev.filter((i) => !(i.productId === productId && i.variantId === variantId));
        }
        const product = products.find((p) => p.id === productId);
        const variant = product?.variants.find((v) => v.id === variantId);
        const maxStock = variant?.stock ?? product?.stock ?? 99;
        return prev.map((i) =>
          i.productId === productId && i.variantId === variantId
            ? { ...i, quantity: Math.min(maxStock, quantity) }
            : i
        );
      });
    },
    [products]
  );

  const removeFromCart = useCallback(
    (productId, variantId) => {
      setCart((prev) => prev.filter((i) => !(i.productId === productId && i.variantId === variantId)));
      showToast('Item removed from your bag.');
    },
    [showToast]
  );

  const clearCart = useCallback(() => {
    setCart([]);
    setAppliedCoupon(null);
  }, []);

  const applyCoupon = useCallback(
    async (code) => {
      const normalized = String(code || '').trim().toUpperCase();
      if (!normalized) {
        return { valid: false, message: 'Enter a coupon code to apply.' };
      }
      try {
        const res = await storefrontFetch('/api/coupons/validate', { method: 'POST', body: { code: normalized, subtotal } });
        setAppliedCoupon({ code: res.coupon?.code || normalized, discount: res.discount });
        showToast(res.message);
        return res;
      } catch (err) {
        if (err?.status) {
          return { valid: false, message: err.message };
        }
        // Offline fallback while the API is not reachable.
        const fallback = evaluateCoupon(normalized, subtotal);
        if (fallback.valid) {
          setAppliedCoupon({ code: fallback.coupon.code, discount: fallback.discount });
          showToast(fallback.message);
        }
        return fallback;
      }
    },
    [subtotal, showToast]
  );

  const removeCoupon = useCallback(() => {
    setAppliedCoupon(null);
    showToast('Coupon removed.');
  }, [showToast]);

  // Wishlist actions
  const wishlistProducts = useMemo(
    () => wishlist.map((id) => products.find((p) => p.id === id)).filter(Boolean),
    [wishlist, products]
  );

  const isWishlisted = useCallback((productId) => wishlist.includes(productId), [wishlist]);

  const toggleWishlist = useCallback(
    (productId) => {
      const product = products.find((p) => p.id === productId);
      const exists = wishlist.includes(productId);
      setWishlist((prev) => {
        if (prev.includes(productId)) return prev.filter((id) => id !== productId);
        return [productId, ...prev];
      });
      if (getUserToken()) {
        const request = exists
          ? storefrontFetch(`/api/users/wishlist/${encodeURIComponent(productId)}`, { method: 'DELETE' })
          : storefrontFetch('/api/users/wishlist', { method: 'POST', body: { product_id: productId } });
        request.catch(() => {});
      }
      if (exists) {
        showToast(product ? `Removed ${product.shortName || product.name} from wishlist.` : 'Removed from wishlist.');
      } else {
        showToast(product ? `Saved ${product.shortName || product.name} to wishlist.` : 'Saved to wishlist.');
      }
    },
    [wishlist, products, showToast]
  );

  // Reviews (stored in MySQL; new reviews wait for admin approval)
  const addReview = useCallback(
    ({ name, city, rating, text, productId = null }) => {
      const trimmed = String(text || '').trim();
      if (!trimmed) return false;
      const cleanName = String(name || '').trim() || 'Guest';
      const cleanRating = Math.min(5, Math.max(1, Number(rating) || 5));

      storefrontFetch('/api/reviews', {
        method: 'POST',
        body: { name: cleanName, rating: cleanRating, text: trimmed, product_id: productId },
      })
        .then(() => {
          showToast('Thank you — your review has been submitted for approval.');
        })
        .catch((err) => {
          showToast(err.message || 'Could not submit the review right now.', 'error');
        });
      return true;
    },
    [showToast]
  );

  // Auth / Account (backend JWT auth with bcrypt-hashed passwords)
  const login = useCallback(
    async (email, password) => {
      try {
        const data = await storefrontFetch('/api/users/login', { method: 'POST', body: { email, password } });
        saveUserSession(data.token, data.user);
        setCurrentUser(data.user);
        showToast(`Welcome back, ${String(data.user.name || 'there').split(' ')[0]}.`);
        return { ok: true, user: data.user };
      } catch (err) {
        return { ok: false, message: err.message || 'Could not sign in.' };
      }
    },
    [showToast]
  );

  const register = useCallback(
    async ({ name, email, phone, password }) => {
      try {
        const data = await storefrontFetch('/api/users/register', {
          method: 'POST',
          body: { name, email, phone, password },
        });
        saveUserSession(data.token, data.user);
        setCurrentUser(data.user);
        showToast(`Welcome to Elara by Pragati, ${String(data.user.name).split(' ')[0]}.`);
        return { ok: true, user: data.user };
      } catch (err) {
        return { ok: false, message: err.message || 'Could not create the account.' };
      }
    },
    [showToast]
  );

  const logout = useCallback(() => {
    clearUserSession();
    setCurrentUser(null);
    setRemoteOrders([]);
    showToast('You have been signed out.');
  }, [showToast]);

  const setSessionUser = useCallback((user) => {
    setCurrentUser(user);
    saveUserSession(null, user);
  }, []);

  const updateProfile = useCallback(
    async (patch) => {
      if (!currentUser) return { ok: false };
      try {
        const res = await storefrontFetch('/api/users/profile', {
          method: 'PUT',
          body: { name: patch.name ?? currentUser.name, phone: patch.phone ?? currentUser.phone ?? '' },
        });
        setSessionUser(res.user);
        showToast('Profile details updated.');
        return { ok: true };
      } catch (err) {
        showToast(err.message || 'Could not update the profile.', 'error');
        return { ok: false, message: err.message };
      }
    },
    [currentUser, setSessionUser, showToast]
  );

  const saveAddress = useCallback(
    async (address) => {
      if (!currentUser) return;
      try {
        const res = address.id
          ? await storefrontFetch(`/api/users/addresses/${address.id}`, { method: 'PUT', body: address })
          : await storefrontFetch('/api/users/addresses', { method: 'POST', body: address });
        setSessionUser({ ...currentUser, addresses: res.addresses || [] });
        showToast(address.id ? 'Address updated.' : 'New address saved.');
      } catch (err) {
        showToast(err.message || 'Could not save the address.', 'error');
      }
    },
    [currentUser, setSessionUser, showToast]
  );

  const deleteAddress = useCallback(
    async (addressId) => {
      if (!currentUser) return;
      try {
        const res = await storefrontFetch(`/api/users/addresses/${addressId}`, { method: 'DELETE' });
        setSessionUser({ ...currentUser, addresses: res.addresses || [] });
        showToast('Address removed.');
      } catch (err) {
        showToast(err.message || 'Could not remove the address.', 'error');
      }
    },
    [currentUser, setSessionUser, showToast]
  );

  const setDefaultAddress = useCallback(
    async (addressId) => {
      if (!currentUser) return;
      try {
        const res = await storefrontFetch(`/api/users/addresses/${addressId}/default`, { method: 'POST' });
        setSessionUser({ ...currentUser, addresses: res.addresses || [] });
        showToast('Default shipping address updated.');
      } catch (err) {
        showToast(err.message || 'Could not update the default address.', 'error');
      }
    },
    [currentUser, setSessionUser, showToast]
  );

  const refreshRemoteOrders = useCallback(() => {
    if (!getUserToken()) return;
    storefrontFetch('/api/users/orders')
      .then((res) => {
        if (Array.isArray(res?.orders)) setRemoteOrders(res.orders);
      })
      .catch(() => {});
  }, []);

  // Save the verified order receipt for immediate screen render
  const saveConfirmedOrder = useCallback(
    (confirmedOrder) => {
      if (!confirmedOrder) return;
      setLocalOrders((prev) => [confirmedOrder, ...prev.filter((o) => o.id !== confirmedOrder.id)]);
      clearCart();
      refreshRemoteOrders();
      showToast(`Order ${confirmedOrder.id} confirmed!`);
    },
    [clearCart, refreshRemoteOrders, showToast]
  );

  const orders = useMemo(() => {
    const map = new Map();
    [...remoteOrders, ...localOrders].forEach((o) => map.set(o.id, o));
    return Array.from(map.values());
  }, [remoteOrders, localOrders]);

  const userOrders = useMemo(() => (currentUser ? orders : localOrders), [currentUser, orders, localOrders]);

  const value = {
    products,
    cartItems,
    bagCount,
    subtotal,
    appliedCouponCode: appliedCoupon?.code || '',
    couponState,
    couponDiscount,
    shippingMethod,
    setShippingMethod,
    shippingCost,
    total,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    applyCoupon,
    removeCoupon,
    wishlist,
    wishlistProducts,
    wishlistCount: wishlist.length,
    isWishlisted,
    toggleWishlist,
    reviews,
    addReview,
    currentUser,
    login,
    register,
    logout,
    updateProfile,
    saveAddress,
    deleteAddress,
    setDefaultAddress,
    orders,
    userOrders,
    saveConfirmedOrder,
    checkoutDraft,
    setCheckoutDraft,
    isBagOpen,
    setIsBagOpen,
    isWishlistOpen,
    setIsWishlistOpen,
    quickViewProduct,
    setQuickViewProduct,
    toasts,
    showToast,
    dismissToast,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
