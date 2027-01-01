import { useEffect, useState } from 'react';
import { apiFetch } from '../api';

const EMPTY = { code: '', discount_type: 'flat', value: '', expiry_date: '', is_active: true };

export default function CouponsPage() {
  const [coupons, setCoupons] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const data = await apiFetch('/api/admin/coupons');
      setCoupons(data.coupons || []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => { load(); }, []);

  const reset = () => {
    setForm(EMPTY);
    setEditingId(null);
    setError('');
  };

  const handleEdit = (c) => {
    setEditingId(c.id);
    setForm({
      code: c.code,
      discount_type: c.discount_type,
      value: String(c.value),
      expiry_date: c.expiry_date ? String(c.expiry_date).slice(0, 10) : '',
      is_active: Boolean(c.is_active),
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const body = { ...form, value: Number(form.value) };
      if (editingId) {
        await apiFetch(`/api/admin/coupons/${editingId}`, { method: 'PUT', body });
      } else {
        await apiFetch('/api/admin/coupons', { method: 'POST', body });
      }
      reset();
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggle = async (c) => {
    try {
      await apiFetch(`/api/admin/coupons/${c.id}`, {
        method: 'PUT',
        body: {
          code: c.code,
          discount_type: c.discount_type,
          value: c.value,
          expiry_date: c.expiry_date ? String(c.expiry_date).slice(0, 10) : null,
          is_active: !c.is_active,
        },
      });
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this coupon?')) return;
    try {
      await apiFetch(`/api/admin/coupons/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-semibold">Coupons &amp; Discounts</h1>

      {error && (
        <p className="rounded border border-[#E7BEB6] bg-[#FBECE9] px-3 py-2 text-xs text-[#963A2A]">{error}</p>
      )}

      <form onSubmit={handleSubmit} className="space-y-4 rounded border border-[#E4D5BE] bg-[#FFFDF9] p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">{editingId ? 'Edit Coupon' : 'Create Coupon'}</h2>
          {editingId && (
            <button type="button" onClick={reset} className="text-xs underline text-[#6E553D]">Cancel</button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">Code</label>
            <input
              type="text"
              required
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              placeholder="ELARA10"
              className="w-full rounded border border-[#E4D5BE] bg-white px-3 py-2 text-sm font-mono focus:border-[#A67C3D] focus:ring-0"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">Type</label>
            <select
              value={form.discount_type}
              onChange={(e) => setForm({ ...form, discount_type: e.target.value })}
              className="w-full rounded border border-[#E4D5BE] bg-white px-3 py-2 text-sm focus:border-[#A67C3D] focus:ring-0"
            >
              <option value="flat">Flat (INR)</option>
              <option value="percent">Percent (%)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">Value</label>
            <input
              type="number"
              required
              min="0.01"
              step="0.01"
              value={form.value}
              onChange={(e) => setForm({ ...form, value: e.target.value })}
              className="w-full rounded border border-[#E4D5BE] bg-white px-3 py-2 text-sm focus:border-[#A67C3D] focus:ring-0"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">Expiry Date</label>
            <input
              type="date"
              value={form.expiry_date}
              onChange={(e) => setForm({ ...form, expiry_date: e.target.value })}
              className="w-full rounded border border-[#E4D5BE] bg-white px-3 py-2 text-sm focus:border-[#A67C3D] focus:ring-0"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              className="rounded border-[#E4D5BE] text-[#A67C3D]"
            />
            Active
          </label>
          <button
            type="submit"
            className="rounded bg-[#432A15] px-5 py-2 text-xs font-bold uppercase tracking-[1.2px] text-white hover:bg-[#2F1D0E]"
          >
            {editingId ? 'Save Coupon' : 'Create Coupon'}
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded border border-[#E4D5BE] bg-[#FFFDF9]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E4D5BE] bg-[#F8F3E9] text-xs uppercase tracking-wider text-[#6E553D]">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Discount</th>
              <th className="px-4 py-3">Expiry</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E4D5BE]">
            {coupons.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#6E553D]">No coupons yet.</td>
              </tr>
            ) : (
              coupons.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3 font-mono font-bold">{c.code}</td>
                  <td className="px-4 py-3">{c.discount_type === 'percent' ? `${c.value}%` : `INR ${c.value}`}</td>
                  <td className="px-4 py-3 text-xs">{c.expiry_date ? String(c.expiry_date).slice(0, 10) : '—'}</td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => handleToggle(c)}
                      className={`rounded px-2 py-0.5 text-xs font-bold ${
                        c.is_active ? 'bg-emerald-50 text-emerald-800' : 'bg-stone-100 text-stone-600'
                      }`}
                    >
                      {c.is_active ? 'Active' : 'Inactive'}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button type="button" onClick={() => handleEdit(c)} className="text-xs font-semibold text-[#A67C3D] hover:underline">Edit</button>
                    <button type="button" onClick={() => handleDelete(c.id)} className="text-xs font-semibold text-[#963A2A] hover:underline">Delete</button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
