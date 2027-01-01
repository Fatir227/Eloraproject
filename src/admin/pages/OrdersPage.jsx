import { useEffect, useState } from 'react';
import { apiFetch } from '../api';

const STATUS_OPTIONS = [
  { value: 'new', label: 'New' },
  { value: 'processing', label: 'Processing' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
];

function formatMoney(n) {
  return `INR ${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
}

function formatDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [expandedId, setExpandedId] = useState(null);
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState(null);

  const load = async () => {
    try {
      const data = await apiFetch('/api/admin/orders');
      setOrders(data.orders || []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleStatusChange = async (id, status) => {
    setError('');
    setSavingId(id);
    try {
      await apiFetch(`/api/admin/orders/${id}`, { method: 'PATCH', body: { status } });
      setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status, order_status: status } : o)));
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">Orders</h1>
          <p className="mt-1 text-xs text-[#6E553D]">
            Paid orders appear here. Update the delivery status as each order moves forward.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="rounded border border-[#E4D5BE] bg-white px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-[#432A15] hover:border-[#A67C3D]"
        >
          Refresh
        </button>
      </div>

      {error && (
        <p className="rounded border border-[#E7BEB6] bg-[#FBECE9] px-3 py-2 text-xs text-[#963A2A]">{error}</p>
      )}

      <div className="overflow-x-auto rounded border border-[#E4D5BE] bg-[#FFFDF9]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E4D5BE] bg-[#F8F3E9] text-xs uppercase tracking-wider text-[#6E553D]">
            <tr>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Payment</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E4D5BE]">
            {orders.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-xs text-[#6E553D]">
                  No orders yet.
                </td>
              </tr>
            ) : (
              orders.map((order) => {
                const isExpanded = expandedId === order.id;
                return (
                  <FragmentRow
                    key={order.id}
                    order={order}
                    isExpanded={isExpanded}
                    saving={savingId === order.id}
                    onToggle={() => setExpandedId(isExpanded ? null : order.id)}
                    onStatusChange={handleStatusChange}
                  />
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FragmentRow({ order, isExpanded, saving, onToggle, onStatusChange }) {
  const currentStatus = order.order_status || statusValue(order);
  return (
    <>
      <tr>
        <td className="px-4 py-3">
          <p className="font-mono font-semibold">{order.order_code}</p>
          <p className="text-xs text-[#6E553D]">{formatDate(order.created_at)}</p>
        </td>
        <td className="px-4 py-3">
          <p className="font-semibold">{order.customer_name}</p>
          <p className="text-xs text-[#6E553D]">
            {order.customer_email} · {order.customer_phone}
          </p>
        </td>
        <td className="px-4 py-3">
          <span
            className={`rounded px-2 py-0.5 text-xs font-bold ${
              order.payment_status === 'paid'
                ? 'bg-emerald-50 text-emerald-800'
                : order.payment_status === 'pending'
                  ? 'bg-amber-50 text-amber-800'
                  : 'bg-red-100 text-red-700'
            }`}
          >
            {order.payment_status}
          </span>
        </td>
        <td className="px-4 py-3 text-right font-mono">{formatMoney(order.total ?? order.amount)}</td>
        <td className="px-4 py-3">
          <select
            value={currentStatus}
            disabled={saving || order.payment_status !== 'paid'}
            onChange={(e) => onStatusChange(order.id, e.target.value)}
            className="rounded border border-[#E4D5BE] bg-white px-2 py-1 text-xs capitalize focus:border-[#A67C3D] focus:ring-0 disabled:opacity-60"
          >
            {STATUS_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </td>
        <td className="px-4 py-3 text-right">
          <button
            type="button"
            onClick={onToggle}
            className="text-xs font-semibold text-[#A67C3D] hover:underline"
          >
            {isExpanded ? 'Hide' : 'View'}
          </button>
        </td>
      </tr>
      {isExpanded && (
        <tr className="bg-[#FAF5EB]">
          <td colSpan={6} className="px-4 py-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#6E553D]">Items</p>
                <ul className="mt-1 space-y-1 text-xs">
                  {(order.items || []).map((it, idx) => (
                    <li key={idx} className="flex justify-between gap-3">
                      <span>
                        {it.name} {it.variantName ? `(${it.variantName})` : ''} × {it.quantity}
                      </span>
                      <span className="font-mono">{formatMoney(it.price * it.quantity)}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-[#6E553D]">
                  Subtotal {formatMoney(order.subtotal)} · Discount {formatMoney(order.discount)} · Shipping{' '}
                  {formatMoney(order.shippingCost)}
                  {order.coupon_code ? ` · Coupon ${order.coupon_code}` : ''}
                </p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#6E553D]">Delivery</p>
                <p className="mt-1 text-xs">{order.address}</p>
                {order.gift_note && <p className="mt-1 text-xs italic">Gift note: {order.gift_note}</p>}
                {order.razorpay_payment_id && (
                  <p className="mt-1 text-xs text-[#6E553D]">Payment ID: {order.razorpay_payment_id}</p>
                )}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function statusValue(order) {
  const label = String(order.status || '').toLowerCase();
  const map = {
    confirmed: 'new',
    new: 'new',
    processing: 'processing',
    shipped: 'shipped',
    delivered: 'delivered',
    cancelled: 'cancelled',
  };
  return map[label] || 'new';
}
