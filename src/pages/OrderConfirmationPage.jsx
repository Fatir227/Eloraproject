import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { formatDate, formatINR } from '../utils/format';
import { storefrontFetch } from '../utils/api';

export default function OrderConfirmationPage() {
  const { orderId } = useParams();
  const { orders, products } = useStore();
  const localOrder = orders.find((o) => o.id === orderId);
  const [remoteOrder, setRemoteOrder] = useState(null);

  // Fall back to the backend order API using either session auth or the opaque X-Receipt-Token header.
  useEffect(() => {
    if (localOrder) return undefined;
    let active = true;
    let receiptToken = '';
    try {
      receiptToken = sessionStorage.getItem(`elara_receipt_${orderId}`) || '';
    } catch {
      receiptToken = '';
    }
    storefrontFetch(`/api/orders/code/${encodeURIComponent(orderId)}`, {
      headers: receiptToken ? { 'X-Receipt-Token': receiptToken } : undefined,
    })
      .then((res) => {
        if (active && res?.order) setRemoteOrder(res.order);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [orderId, localOrder]);

  const order = localOrder || remoteOrder;

  if (!order) {
    return (
      <div className="max-w-3xl mx-auto px-4 md:px-8 py-20 text-center flex flex-col items-center gap-4">
        <span className="font-label text-label-sm uppercase text-light-secondary">ORDERS</span>
        <h1 className="font-headline text-headline-lg text-light-on-surface">Order not found</h1>
        <p className="font-body text-body-md text-light-on-surface-variant">
          We couldn’t find an order matching <span className="font-mono">{orderId}</span> in local storage.
        </p>
        <Link
          to="/shop"
          className="mt-2 px-7 py-3 bg-light-primary text-light-on-primary font-label text-label-sm uppercase hover:bg-light-on-surface-variant"
        >
          CONTINUE SHOPPING
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-8 py-12 md:py-16">
      <div className="bg-light-surface-container-lowest border border-light-outline-variant p-6 md:p-12">
        <div className="text-center flex flex-col items-center gap-3 pb-8 border-b border-light-outline-variant">
          <div className="w-12 h-12 rounded-full bg-light-surface-container border border-accent flex items-center justify-center text-light-primary">
            <span className="material-symbols-outlined text-title-lg">check</span>
          </div>
          <span className="font-label text-label-sm uppercase text-light-secondary">
            ORDER CONFIRMED
          </span>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
            {order.customer?.name
              ? `Thank you, ${order.customer.name.split(' ')[0]}.`
              : 'Thank you for your order.'}
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
            Your order is confirmed. Save your order ID below — confirmation and tracking updates are sent via email and WhatsApp.
          </p>
          <div className="mt-2 px-4 py-2 bg-light-surface-container border border-light-outline-variant font-mono text-body-md text-light-on-surface">
            ORDER ID: {order.id}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 py-6 border-b border-light-outline-variant font-body text-body-sm">
          <div>
            <span className="font-label text-label-sm uppercase text-light-secondary block mb-1">
              ORDER DATE
            </span>
            <span className="text-light-on-surface">{formatDate(order.createdAt)}</span>
          </div>
          <div>
            <span className="font-label text-label-sm uppercase text-light-secondary block mb-1">
              EST. DELIVERY
            </span>
            <span className="text-light-on-surface">{order.estimatedDelivery}</span>
          </div>
          <div>
            <span className="font-label text-label-sm uppercase text-light-secondary block mb-1">
              PAYMENT
            </span>
            <span className="text-light-on-surface">{order.paymentLabel}</span>
          </div>
        </div>

        {order.address && (
          <div className="py-6 border-b border-light-outline-variant">
            <span className="font-label text-label-sm uppercase text-light-secondary block mb-2">
              SHIPPING TO
            </span>
            <p className="font-body text-body-md text-light-on-surface">
              <strong>{order.address.fullName}</strong> · {order.address.phone}
              <br />
              {order.address.line1}
              {order.address.line2 ? `, ${order.address.line2}` : ''}
              <br />
              {order.address.city}, {order.address.state} — {order.address.pincode}
            </p>
            {order.giftNote && (
              <p className="font-body text-body-sm italic text-light-on-surface-variant mt-2">
                Gift note: “{order.giftNote}”
              </p>
            )}
          </div>
        )}

        <div className="py-6 border-b border-light-outline-variant">
          <span className="font-label text-label-sm uppercase text-light-secondary block mb-3">
            ITEMS ({order.items.reduce((s, i) => s + i.quantity, 0)})
          </span>
          <ul className="divide-y divide-light-outline-variant">
            {order.items.map((item, idx) => {
              const prod =
                products.find(
                  (p) => String(p.dbId) === String(item.productId) || p.id === item.productId
                ) || (item.image ? { image: item.image } : null);
              return (
                <li key={`${item.productId}-${idx}`} className="py-3 flex items-center gap-4">
                  {prod && (
                    <img
                      src={prod.image}
                      alt={item.name}
                      className="w-14 h-14 object-cover bg-light-surface-container shrink-0"
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-title text-title-md text-light-on-surface">{item.name}</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {item.variantName} × {item.quantity}
                    </p>
                  </div>
                  <span className="font-body font-bold text-body-md text-light-on-surface tabular-nums">
                    {formatINR(item.price * item.quantity)}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="py-6 flex flex-col gap-2 font-body text-body-md">
          <div className="flex justify-between text-light-on-surface-variant">
            <span>Subtotal</span>
            <span className="tabular-nums">{formatINR(order.subtotal)}</span>
          </div>
          {order.discount > 0 && (
            <div className="flex justify-between text-light-error">
              <span>Coupon ({order.couponCode})</span>
              <span className="tabular-nums">−{formatINR(order.discount)}</span>
            </div>
          )}
          <div className="flex justify-between text-light-on-surface-variant">
            <span>{order.shippingLabel}</span>
            <span className="tabular-nums">
              {order.shippingCost === 0 ? 'FREE' : formatINR(order.shippingCost)}
            </span>
          </div>
          <div className="flex justify-between font-bold text-title-lg text-light-on-surface border-t border-light-outline-variant pt-3 mt-1">
            <span>Total Paid</span>
            <span className="tabular-nums">{formatINR(order.total)}</span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-4">
          <Link
            to="/shop"
            className="flex-1 py-3.5 text-center bg-light-primary text-light-on-primary font-label text-label-sm uppercase hover:bg-light-on-surface-variant transition-colors duration-state-change"
          >
            CONTINUE SHOPPING
          </Link>
        </div>
      </div>
    </div>
  );
}
