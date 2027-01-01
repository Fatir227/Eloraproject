import { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { PRODUCTS } from '../data/products';
import { INITIAL_REVIEWS } from '../data/reviews';
import { INITIAL_ORDERS, INITIAL_USERS } from '../data/users';
import {
  SHIPPING_OPTIONS,
  calculateShippingCost,
  evaluateCoupon,
} from '../data/coupons';
import { generateOrderId, readStorage, writeStorage } from '../utils/format';
import { normalizeApiProduct, storefrontFetch } from '../utils/api';

const StoreContext = createContext(null);

const STORAGE_KEYS = {
  cart: 'elara_cart_v1',
  wishlist: 'elara_wishlist_v1',
  reviews: 'elara_reviews_v1',
  coupon: 'elara_coupon_v1',
  shipping: 'elara_shipping_v1',
  users: 'elara_users_v1',
  session: 'elara_session_v1',
  orders: 'elara_orders_v1',
  checkoutDraft: 'elara_checkout_draft_v1',
};

export function StoreProvider({ children }) {
  const [products, setProducts] = useState(PRODUCTS);
  const [cart, setCart] = useState(() => readStorage(STORAGE_KEYS.cart, []));
  const [wishlist, setWishlist] = useState(() => readStorage(STORAGE_KEYS.wishlist, []));
  const [reviews, setReviews] = useState(() => readStorage(STORAGE_KEYS.reviews, INITIAL_REVIEWS));
  const [appliedCouponCode, setAppliedCouponCode] = useState(() =>
    readStorage(STORAGE_KEYS.coupon, '')
  );
  const [shippingMethod, setShippingMethod] = useState(() => {
    const stored = readStorage(STORAGE_KEYS.shipping, 'standard');
    return SHIPPING_OPTIONS.some((s) => s.id === stored) ? stored : 'standard';
  });
  const [users, setUsers] = useState(() => readStorage(STORAGE_KEYS.users, INITIAL_USERS));
  const [currentUserId, setCurrentUserId] = useState(() =>
    readStorage(STORAGE_KEYS.session, null)
  );
  const [orders, setOrders] = useState(() => readStorage(STORAGE_KEYS.orders, INITIAL_ORDERS));
  const [checkoutDraft, setCheckoutDraft] = useState(() =>
    readStorage(STORAGE_KEYS.checkoutDraft, {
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
    })
  );

  // UI overlays
  const [isBagOpen, setIsBagOpen] = useState(false);
  const [isWishlistOpen, setIsWishlistOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState(null);
  const [toasts, setToasts] = useState([]);

  // Hydrate products and approved reviews from backend API (falls back to mock data if API offline)
  useEffect(() => {
    let active = true;
    storefrontFetch('/api/products')
      .then((res) => {
        if (active && Array.isArray(res?.products) && res.products.length > 0) {
          setProducts(res.products.map(normalizeApiProduct));
        }
      })
      .catch(() => {
        // Keep bundled mock PRODUCTS fallback until backend is running
      });
    storefrontFetch('/api/reviews')
      .then((res) => {
        if (active && Array.isArray(res?.reviews) && res.reviews.length > 0) {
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
      .catch(() => {
        // Keep local mock reviews fallback until backend is running
      });
    return () => {
      active = false;
    };
  }, []);

  // Persist slices to localStorage
  useEffect(() => writeStorage(STORAGE_KEYS.cart, cart), [cart]);
  useEffect(() => writeStorage(STORAGE_KEYS.wishlist, wishlist), [wishlist]);
  useEffect(() => writeStorage(STORAGE_KEYS.reviews, reviews), [reviews]);
  useEffect(() => writeStorage(STORAGE_KEYS.coupon, appliedCouponCode), [appliedCouponCode]);
  useEffect(() => writeStorage(STORAGE_KEYS.shipping, shippingMethod), [shippingMethod]);
  useEffect(() => writeStorage(STORAGE_KEYS.users, users), [users]);
  useEffect(() => writeStorage(STORAGE_KEYS.session, currentUserId), [currentUserId]);
  useEffect(() => writeStorage(STORAGE_KEYS.orders, orders), [orders]);
  useEffect(() => writeStorage(STORAGE_KEYS.checkoutDraft, checkoutDraft), [checkoutDraft]);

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

  const currentUser = useMemo(
    () => users.find((u) => u.id === currentUserId) || null,
    [users, currentUserId]
  );

  // Cart derived details
  const cartItems = useMemo(() => {
    return cart
      .map((entry) => {
        const product = products.find((p) => p.id === entry.productId) || PRODUCTS.find((p) => p.id === entry.productId);
        if (!product) return null;
        const variant =
          product.variants.find((v) => v.id === entry.variantId) || product.variants[0];
        const unitPrice = product.price + (variant?.priceDelta || 0);
        const unitMrp = product.mrp + (variant?.priceDelta || 0);
        const maxStock = variant?.stock ?? product.stock;
        return {
          ...entry,
          key: `${entry.productId}::${variant.id}`,
          product,
          variant,
          unitPrice,
          unitMrp,
          lineTotal: unitPrice * entry.quantity,
          maxStock,
        };
      })
      .filter(Boolean);
  }, [cart, products]);

  const bagCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const subtotal = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.lineTotal, 0),
    [cartItems]
  );

  const couponState = useMemo(() => {
    if (!appliedCouponCode) return { valid: false, coupon: null, discount: 0, message: '' };
    const result = evaluateCoupon(appliedCouponCode, subtotal);
    return result.valid
      ? result
      : { valid: false, coupon: null, discount: 0, message: result.message };
  }, [appliedCouponCode, subtotal]);

  const couponDiscount = couponState.valid ? couponState.discount : 0;
  const subtotalAfterDiscount = Math.max(0, subtotal - couponDiscount);
  const shippingCost = useMemo(
    () => calculateShippingCost(shippingMethod, subtotalAfterDiscount),
    [shippingMethod, subtotalAfterDiscount]
  );
  const total = subtotalAfterDiscount + shippingCost;

  const addToCart = useCallback(
    (productId, variantId = null, quantity = 1, { silent = false, openDrawer = false } = {}) => {
      const product = PRODUCTS.find((p) => p.id === productId);
      if (!product) return false;
      const resolvedVariant =
        product.variants.find((v) => v.id === variantId) ||
        product.variants.find((v) => v.stock > 0) ||
        product.variants[0];
      if (!resolvedVariant || resolvedVariant.stock <= 0) {
        showToast('This variant is currently out of stock.', 'error');
        return false;
      }

      setCart((prev) => {
        const idx = prev.findIndex(
          (i) => i.productId === product.id && i.variantId === resolvedVariant.id
        );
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
    [showToast]
  );

  const updateCartQuantity = useCallback((productId, variantId, quantity) => {
    setCart((prev) => {
      if (quantity <= 0) {
        return prev.filter((i) => !(i.productId === productId && i.variantId === variantId));
      }
      const product = PRODUCTS.find((p) => p.id === productId);
      const variant = product?.variants.find((v) => v.id === variantId);
      const maxStock = variant?.stock ?? product?.stock ?? 99;
      return prev.map((i) =>
        i.productId === productId && i.variantId === variantId
          ? { ...i, quantity: Math.min(maxStock, quantity) }
          : i
      );
    });
  }, []);

  const removeFromCart = useCallback(
    (productId, variantId) => {
      setCart((prev) =>
        prev.filter((i) => !(i.productId === productId && i.variantId === variantId))
      );
      showToast('Item removed from your bag.');
    },
    [showToast]
  );

  const clearCart = useCallback(() => {
    setCart([]);
    setAppliedCouponCode('');
  }, []);

  const applyCoupon = useCallback(
    (code) => {
      const result = evaluateCoupon(code, subtotal);
      if (result.valid) {
        setAppliedCouponCode(result.coupon.code);
        showToast(result.message);
      }
      return result;
    },
    [subtotal, showToast]
  );

  const removeCoupon = useCallback(() => {
    setAppliedCouponCode('');
    showToast('Coupon removed.');
  }, [showToast]);

  // Wishlist actions
  const wishlistProducts = useMemo(
    () => wishlist.map((id) => PRODUCTS.find((p) => p.id === id)).filter(Boolean),
    [wishlist]
  );

  const isWishlisted = useCallback((productId) => wishlist.includes(productId), [wishlist]);

  const toggleWishlist = useCallback(
    (productId) => {
      const product = PRODUCTS.find((p) => p.id === productId);
      const exists = wishlist.includes(productId);
      setWishlist((prev) => {
        if (prev.includes(productId)) {
          return prev.filter((id) => id !== productId);
        }
        return [productId, ...prev];
      });
      if (exists) {
        showToast(
          product
            ? `Removed ${product.shortName || product.name} from wishlist.`
            : 'Removed from wishlist.'
        );
      } else {
        showToast(
          product
            ? `Saved ${product.shortName || product.name} to wishlist.`
            : 'Saved to wishlist.'
        );
      }
    },
    [wishlist, showToast]
  );

  // Reviews (submits to backend API; falls back to local state if API offline)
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
        .catch(() => {
          const entry = {
            id: `rev-${Date.now()}`,
            name: cleanName,
            city: String(city || '').trim() || 'India',
            rating: cleanRating,
            text: trimmed,
            productId,
            isSample: false,
            createdAt: new Date().toISOString(),
          };
          setReviews((prev) => [entry, ...prev]);
          showToast('Thank you — your review has been posted locally (API offline).');
        });
      return true;
    },
    [showToast]
  );

  // Auth / Account
  const login = useCallback(
    (email, password) => {
      const normalized = String(email || '').trim().toLowerCase();
      const found = users.find((u) => u.email.toLowerCase() === normalized);
      if (!found) {
        return { ok: false, message: 'No account found with this email address.' };
      }
      if (found.password !== password) {
        return { ok: false, message: 'Incorrect password. Demo password is "elara123".' };
      }
      setCurrentUserId(found.id);
      showToast(`Welcome back, ${found.name.split(' ')[0]}.`);
      return { ok: true, user: found };
    },
    [users, showToast]
  );

  const register = useCallback(
    ({ name, email, phone, password }) => {
      const normalized = String(email || '').trim().toLowerCase();
      if (users.some((u) => u.email.toLowerCase() === normalized)) {
        return { ok: false, message: 'An account with this email already exists.' };
      }
      const newUser = {
        id: `usr-${Date.now()}`,
        name: name.trim(),
        email: normalized,
        phone: (phone || '').trim(),
        password,
        joinedAt: new Date().toISOString(),
        addresses: [],
      };
      setUsers((prev) => [newUser, ...prev]);
      setCurrentUserId(newUser.id);
      showToast(`Welcome to Elara by Pragati, ${newUser.name.split(' ')[0]}.`);
      return { ok: true, user: newUser };
    },
    [users, showToast]
  );

  const logout = useCallback(() => {
    setCurrentUserId(null);
    showToast('You have been signed out.');
  }, [showToast]);

  const updateProfile = useCallback(
    (patch) => {
      if (!currentUserId) return;
      setUsers((prev) =>
        prev.map((u) => (u.id === currentUserId ? { ...u, ...patch } : u))
      );
      showToast('Profile details updated.');
    },
    [currentUserId, showToast]
  );

  const saveAddress = useCallback(
    (address) => {
      if (!currentUserId) return;
      setUsers((prev) =>
        prev.map((u) => {
          if (u.id !== currentUserId) return u;
          const isNew = !address.id;
          const nextId = isNew ? `addr-${Date.now()}` : address.id;
          let list = isNew
            ? [...u.addresses, { ...address, id: nextId }]
            : u.addresses.map((a) => (a.id === nextId ? { ...a, ...address } : a));
          if (address.isDefault || list.length === 1) {
            list = list.map((a) => ({ ...a, isDefault: a.id === nextId }));
          }
          return { ...u, addresses: list };
        })
      );
      showToast(address.id ? 'Address updated.' : 'New address saved.');
    },
    [currentUserId, showToast]
  );

  const deleteAddress = useCallback(
    (addressId) => {
      if (!currentUserId) return;
      setUsers((prev) =>
        prev.map((u) => {
          if (u.id !== currentUserId) return u;
          const filtered = u.addresses.filter((a) => a.id !== addressId);
          if (filtered.length > 0 && !filtered.some((a) => a.isDefault)) {
            filtered[0] = { ...filtered[0], isDefault: true };
          }
          return { ...u, addresses: filtered };
        })
      );
      showToast('Address removed.');
    },
    [currentUserId, showToast]
  );

  const setDefaultAddress = useCallback(
    (addressId) => {
      if (!currentUserId) return;
      setUsers((prev) =>
        prev.map((u) =>
          u.id === currentUserId
            ? {
                ...u,
                addresses: u.addresses.map((a) => ({
                  ...a,
                  isDefault: a.id === addressId,
                })),
              }
            : u
        )
      );
      showToast('Default shipping address updated.');
    },
    [currentUserId, showToast]
  );

  // Save verified backend order confirmation locally for immediate screen render
  const saveConfirmedOrder = useCallback(
    (confirmedOrder) => {
      if (!confirmedOrder) return;
      setOrders((prev) => [confirmedOrder, ...prev.filter((o) => o.id !== confirmedOrder.id)]);
      clearCart();
      showToast(`Order ${confirmedOrder.id} confirmed!`);
    },
    [clearCart, showToast]
  );

  // Orders (legacy mock fallback retained for local offline testing only)
  const placeOrder = useCallback(
    ({ customer, address, paymentMethod, paymentLabel, giftNote }) => {
      if (cartItems.length === 0) return null;
      const shippingOption =
        SHIPPING_OPTIONS.find((s) => s.id === shippingMethod) || SHIPPING_OPTIONS[0];
      const orderId = generateOrderId();
      const etaDate = new Date();
      etaDate.setDate(etaDate.getDate() + (shippingMethod === 'pickup' ? 1 : 5));
      const estimatedDelivery = new Intl.DateTimeFormat('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(etaDate);

      const newOrder = {
        id: orderId,
        userId: currentUserId || null,
        createdAt: new Date().toISOString(),
        status: 'Confirmed',
        estimatedDelivery,
        paymentMethod,
        paymentLabel,
        shippingMethod,
        shippingLabel: shippingOption.label,
        couponCode: couponState.valid ? couponState.coupon.code : '',
        subtotal,
        discount: couponDiscount,
        shippingCost,
        total,
        giftNote: (giftNote || '').trim(),
        customer,
        address,
        items: cartItems.map((item) => ({
          productId: item.product.id,
          slug: item.product.slug,
          name: item.product.name,
          variantName: item.variant.name,
          price: item.unitPrice,
          quantity: item.quantity,
        })),
      };

      setOrders((prev) => [newOrder, ...prev]);
      clearCart();
      showToast(`Order ${orderId} confirmed!`);
      return newOrder;
    },
    [
      cartItems,
      shippingMethod,
      currentUserId,
      couponState,
      subtotal,
      couponDiscount,
      shippingCost,
      total,
      clearCart,
      showToast,
    ]
  );

  const userOrders = useMemo(() => {
    if (!currentUserId) return orders.filter((o) => !o.userId);
    return orders.filter((o) => o.userId === currentUserId || !o.userId);
  }, [orders, currentUserId]);

  const value = {
    products,
    cartItems,
    bagCount,
    subtotal,
    appliedCouponCode,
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
    placeOrder,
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
