import { useEffect, useState } from 'react';
import { apiFetch } from '../api';

export default function ReviewsPage() {
  const [reviews, setReviews] = useState([]);
  const [form, setForm] = useState({ name: '', rating: '5', text: '' });
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const data = await apiFetch('/api/admin/reviews');
      setReviews(data.reviews || []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => { load(); }, []);

  const handleAdd = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/admin/reviews', {
        method: 'POST',
        body: { name: form.name, rating: Number(form.rating), text: form.text },
      });
      setForm({ name: '', rating: '5', text: '' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const setStatus = async (id, status) => {
    try {
      await apiFetch(`/api/admin/reviews/${id}`, { method: 'PATCH', body: { status } });
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this review?')) return;
    try {
      await apiFetch(`/api/admin/reviews/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-semibold">Reviews</h1>

      {error && (
        <p className="rounded border border-[#E7BEB6] bg-[#FBECE9] px-3 py-2 text-xs text-[#963A2A]">{error}</p>
      )}

      {/* Manual add review (shown on landing page) */}
      <form onSubmit={handleAdd} className="space-y-3 rounded border border-[#E4D5BE] bg-[#FFFDF9] p-5">
        <h2 className="font-display text-xl font-semibold">Add Review</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">Name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded border border-[#E4D5BE] bg-white px-3 py-2 text-sm focus:border-[#A67C3D] focus:ring-0"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">Rating</label>
            <select
              value={form.rating}
              onChange={(e) => setForm({ ...form, rating: e.target.value })}
              className="w-full rounded border border-[#E4D5BE] bg-white px-3 py-2 text-sm focus:border-[#A67C3D] focus:ring-0"
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>{n} / 5</option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">Review Text</label>
          <textarea
            rows={2}
            required
            value={form.text}
            onChange={(e) => setForm({ ...form, text: e.target.value })}
            className="w-full rounded border border-[#E4D5BE] bg-white px-3 py-2 text-sm focus:border-[#A67C3D] focus:ring-0"
          />
        </div>
        <button
          type="submit"
          className="rounded bg-[#432A15] px-5 py-2 text-xs font-bold uppercase tracking-[1.2px] text-white hover:bg-[#2F1D0E]"
        >
          Add Review
        </button>
      </form>

      {/* Reviews List */}
      <div className="space-y-3">
        {reviews.length === 0 ? (
          <p className="rounded border border-[#E4D5BE] bg-[#FFFDF9] p-8 text-center text-xs text-[#6E553D]">
            No reviews yet.
          </p>
        ) : (
          reviews.map((r) => (
            <div key={r.id} className="flex flex-col justify-between gap-3 rounded border border-[#E4D5BE] bg-[#FFFDF9] p-4 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-sm">{r.name}</span>
                  <span className="text-xs font-bold text-[#A67C3D]">{r.rating} / 5</span>
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-bold capitalize ${
                      r.status === 'approved'
                        ? 'bg-emerald-50 text-emerald-800'
                        : r.status === 'rejected'
                        ? 'bg-[#FBECE9] text-[#963A2A]'
                        : 'bg-[#FFF6E5] text-[#7C571B]'
                    }`}
                  >
                    {r.status}
                  </span>
                </div>
                <p className="mt-1 text-sm text-[#6E553D]">{r.text}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {r.status !== 'approved' && (
                  <button
                    type="button"
                    onClick={() => setStatus(r.id, 'approved')}
                    className="rounded border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800"
                  >
                    Approve
                  </button>
                )}
                {r.status !== 'rejected' && (
                  <button
                    type="button"
                    onClick={() => setStatus(r.id, 'rejected')}
                    className="rounded border border-[#E7BEB6] bg-[#FBECE9] px-3 py-1 text-xs font-bold text-[#963A2A]"
                  >
                    Reject
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDelete(r.id)}
                  className="text-xs font-semibold text-[#963A2A] hover:underline"
                >
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
