import { useEffect, useState } from 'react';
import { apiFetch, imageUrl } from '../api';

const DEFAULT_CATEGORIES = ['necklace', 'earrings', 'hair', 'bracelets'];
const EMPTY_FORM = { name: '', title: '', price: '', category: 'earrings', description: '', image: null };

export default function ProductsPage() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const data = await apiFetch('/api/admin/products');
      setProducts(data.products || []);
      if (data.categories?.length) setCategories(data.categories);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => { load(); }, []);

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setError('');
  };

  const handleEdit = (p) => {
    setEditingId(p.id);
    setForm({
      name: p.name,
      title: p.title,
      price: String(p.price),
      category: p.category,
      description: p.description || '',
      image: null,
    });
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('name', form.name);
      fd.append('title', form.title);
      fd.append('price', form.price);
      fd.append('category', form.category);
      fd.append('description', form.description);
      if (form.image) fd.append('image', form.image);

      if (editingId) {
        await apiFetch(`/api/admin/products/${editingId}`, { method: 'PUT', body: fd });
      } else {
        await apiFetch('/api/admin/products', { method: 'POST', body: fd });
      }
      resetForm();
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this product?')) return;
    try {
      await apiFetch(`/api/admin/products/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-semibold">Products</h1>

      {error && (
        <p className="rounded border border-[#E7BEB6] bg-[#FBECE9] px-3 py-2 text-xs text-[#963A2A]">{error}</p>
      )}

      {/* Exact 6 fields only: name, title, price, category, description, image */}
      <form onSubmit={handleSubmit} className="space-y-4 rounded border border-[#E4D5BE] bg-[#FFFDF9] p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">
            {editingId ? 'Edit Product' : 'Add Product'}
          </h2>
          {editingId && (
            <button type="button" onClick={resetForm} className="text-xs underline text-[#6E553D]">
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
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
            <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">Title</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full rounded border border-[#E4D5BE] bg-white px-3 py-2 text-sm focus:border-[#A67C3D] focus:ring-0"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">Price (INR)</label>
            <input
              type="number"
              required
              min="0"
              step="0.01"
              value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })}
              className="w-full rounded border border-[#E4D5BE] bg-white px-3 py-2 text-sm focus:border-[#A67C3D] focus:ring-0"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">Category</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full rounded border border-[#E4D5BE] bg-white px-3 py-2 text-sm capitalize focus:border-[#A67C3D] focus:ring-0"
            >
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">Description</label>
          <textarea
            rows={3}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full rounded border border-[#E4D5BE] bg-white px-3 py-2 text-sm focus:border-[#A67C3D] focus:ring-0"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">
            Image (stored on server)
          </label>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setForm({ ...form, image: e.target.files?.[0] || null })}
            className="block w-full text-xs text-[#6E553D]"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded bg-[#432A15] px-5 py-2 text-xs font-bold uppercase tracking-[1.2px] text-white hover:bg-[#2F1D0E] disabled:opacity-50"
        >
          {saving ? 'Saving…' : editingId ? 'Save Product' : 'Create Product'}
        </button>
      </form>

      {/* Product List */}
      <div className="overflow-x-auto rounded border border-[#E4D5BE] bg-[#FFFDF9]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E4D5BE] bg-[#F8F3E9] text-xs uppercase tracking-wider text-[#6E553D]">
            <tr>
              <th className="px-4 py-3">Image</th>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3 text-right">Price</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E4D5BE]">
            {products.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-xs text-[#6E553D]">
                  No products yet.
                </td>
              </tr>
            ) : (
              products.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3">
                    {p.image_url ? (
                      <img src={imageUrl(p.image_url)} alt={p.name} className="h-11 w-11 rounded object-cover border border-[#E4D5BE]" />
                    ) : (
                      <div className="flex h-11 w-11 items-center justify-center rounded border border-[#E4D5BE] text-[10px] text-[#6E553D]">
                        None
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-semibold">{p.name}</td>
                  <td className="px-4 py-3 text-[#6E553D]">{p.title}</td>
                  <td className="px-4 py-3 capitalize">{p.category}</td>
                  <td className="px-4 py-3 text-right font-mono">INR {Number(p.price).toLocaleString('en-IN')}</td>
                  <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                    <button type="button" onClick={() => handleEdit(p)} className="text-xs font-semibold text-[#A67C3D] hover:underline">
                      Edit
                    </button>
                    <button type="button" onClick={() => handleDelete(p.id)} className="text-xs font-semibold text-[#963A2A] hover:underline">
                      Delete
                    </button>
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
