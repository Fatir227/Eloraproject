import { useEffect, useState } from 'react';
import { apiFetch } from '../api';

export default function InventoryPage() {
  const [items, setItems] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [threshold, setThreshold] = useState(5);
  const [error, setError] = useState('');
  const [savedId, setSavedId] = useState(null);

  const load = async () => {
    try {
      const data = await apiFetch('/api/admin/inventory');
      setItems(data.items || []);
      setThreshold(data.threshold ?? 5);
      const next = {};
      (data.items || []).forEach((i) => { next[i.id] = String(i.stock); });
      setDrafts(next);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => { load(); }, []);

  const handleSave = async (id) => {
    setError('');
    setSavedId(null);
    const stock = Number(drafts[id]);
    try {
      const res = await apiFetch(`/api/admin/inventory/${id}`, {
        method: 'PATCH',
        body: { stock },
      });
      setItems((prev) => prev.map((it) => (it.id === id ? { ...it, stock: res.stock, lowStock: res.lowStock } : it)));
      setSavedId(id);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl font-semibold">Inventory Book</h1>
        <p className="mt-1 text-xs text-[#6E553D]">Low-stock indicator flags products with stock &lt; {threshold}.</p>
      </div>

      {error && (
        <p className="rounded border border-[#E7BEB6] bg-[#FBECE9] px-3 py-2 text-xs text-[#963A2A]">{error}</p>
      )}

      <div className="overflow-x-auto rounded border border-[#E4D5BE] bg-[#FFFDF9]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E4D5BE] bg-[#F8F3E9] text-xs uppercase tracking-wider text-[#6E553D]">
            <tr>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Stock</th>
              <th className="px-4 py-3 text-right">Update</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E4D5BE]">
            {items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#6E553D]">No products found.</td>
              </tr>
            ) : (
              items.map((item) => {
                const isLow = Number(item.stock) < threshold;
                return (
                  <tr key={item.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{item.name}</p>
                      <p className="text-xs text-[#6E553D]">{item.title}</p>
                    </td>
                    <td className="px-4 py-3 capitalize">{item.category}</td>
                    <td className="px-4 py-3">
                      {isLow ? (
                        <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">
                          Low stock
                        </span>
                      ) : (
                        <span className="rounded bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-800">
                          In stock
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={drafts[item.id] ?? ''}
                        onChange={(e) => setDrafts({ ...drafts, [item.id]: e.target.value })}
                        className="w-24 rounded border border-[#E4D5BE] bg-white px-2 py-1 text-right font-mono text-sm focus:border-[#A67C3D] focus:ring-0"
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSave(item.id)}
                        className="rounded bg-[#432A15] px-3 py-1 text-xs font-bold uppercase text-white hover:bg-[#2F1D0E]"
                      >
                        {savedId === item.id ? 'Saved' : 'Save'}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
