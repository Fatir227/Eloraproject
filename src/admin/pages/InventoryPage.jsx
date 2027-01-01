import { useEffect, useState } from 'react';
import { apiFetch } from '../api';

export default function InventoryPage() {
  const [items, setItems] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [threshold, setThreshold] = useState(5);
  const [error, setError] = useState('');
  const [savedKey, setSavedKey] = useState(null);

  const load = async () => {
    try {
      const data = await apiFetch('/api/admin/inventory');
      const list = data.items || [];
      setItems(list);
      setThreshold(data.threshold ?? 5);
      const next = {};
      list.forEach((i) => {
        if (i.variants?.length) {
          i.variants.forEach((v) => {
            next[`v-${v.id}`] = String(v.stock);
          });
        } else {
          next[`p-${i.id}`] = String(i.stock);
        }
      });
      setDrafts(next);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSaveProduct = async (id) => {
    setError('');
    setSavedKey(null);
    const stock = Number(drafts[`p-${id}`]);
    try {
      const res = await apiFetch(`/api/admin/inventory/${id}`, { method: 'PATCH', body: { stock } });
      setItems((prev) => prev.map((it) => (it.id === id ? { ...it, stock: res.stock, lowStock: res.lowStock } : it)));
      setSavedKey(`p-${id}`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveVariant = async (productId, variantId) => {
    setError('');
    setSavedKey(null);
    const stock = Number(drafts[`v-${variantId}`]);
    try {
      const res = await apiFetch(`/api/admin/inventory/variants/${variantId}`, {
        method: 'PATCH',
        body: { stock },
      });
      setItems((prev) =>
        prev.map((it) =>
          it.id === productId
            ? {
                ...it,
                stock: res.productStock,
                lowStock: res.lowStock,
                variants: (it.variants || []).map((v) => (v.id === variantId ? { ...v, stock: res.stock } : v)),
              }
            : it
        )
      );
      setSavedKey(`v-${variantId}`);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl font-semibold">Inventory Book</h1>
        <p className="mt-1 text-xs text-[#6E553D]">
          Stock is tracked for each product option. Low-stock indicator flags stock &lt; {threshold}.
        </p>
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
                <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#6E553D]">
                  No products found.
                </td>
              </tr>
            ) : (
              items.map((item) => {
                const isLow = Number(item.stock) < threshold;
                const hasVariants = item.variants?.length > 0;
                return (
                  <ProductRows
                    key={item.id}
                    item={item}
                    isLow={isLow}
                    hasVariants={hasVariants}
                    drafts={drafts}
                    setDrafts={setDrafts}
                    savedKey={savedKey}
                    onSaveProduct={handleSaveProduct}
                    onSaveVariant={handleSaveVariant}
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

function ProductRows({ item, isLow, hasVariants, drafts, setDrafts, savedKey, onSaveProduct, onSaveVariant }) {
  return (
    <>
      <tr>
        <td className="px-4 py-3">
          <p className="font-semibold">{item.name}</p>
          <p className="text-xs text-[#6E553D]">{item.title}</p>
        </td>
        <td className="px-4 py-3 capitalize">{item.category}</td>
        <td className="px-4 py-3">
          {isLow ? (
            <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">Low stock</span>
          ) : (
            <span className="rounded bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-800">In stock</span>
          )}
        </td>
        <td className="px-4 py-3 text-right">
          {hasVariants ? (
            <span className="font-mono text-sm">{item.stock}</span>
          ) : (
            <input
              type="number"
              min="0"
              step="1"
              value={drafts[`p-${item.id}`] ?? ''}
              onChange={(e) => setDrafts({ ...drafts, [`p-${item.id}`]: e.target.value })}
              className="w-24 rounded border border-[#E4D5BE] bg-white px-2 py-1 text-right font-mono text-sm focus:border-[#A67C3D] focus:ring-0"
            />
          )}
        </td>
        <td className="px-4 py-3 text-right">
          {!hasVariants && (
            <button
              type="button"
              onClick={() => onSaveProduct(item.id)}
              className="rounded bg-[#432A15] px-3 py-1 text-xs font-bold uppercase text-white hover:bg-[#2F1D0E]"
            >
              {savedKey === `p-${item.id}` ? 'Saved' : 'Save'}
            </button>
          )}
        </td>
      </tr>
      {hasVariants &&
        item.variants.map((v) => (
          <tr key={`${item.id}-${v.id}`} className="bg-[#FAF5EB]">
            <td className="px-4 py-2 pl-8 text-xs text-[#6E553D]" colSpan={3}>
              <span className="font-semibold text-[#432A15]">{v.name}</span>
              {v.sku ? ` · ${v.sku}` : ''}
              {Number(v.price_delta) ? ` · price ${Number(v.price_delta) > 0 ? '+' : ''}INR ${v.price_delta}` : ''}
              {Number(v.stock) < 5 && (
                <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                  Low stock
                </span>
              )}
            </td>
            <td className="px-4 py-2 text-right">
              <input
                type="number"
                min="0"
                step="1"
                value={drafts[`v-${v.id}`] ?? ''}
                onChange={(e) => setDrafts({ ...drafts, [`v-${v.id}`]: e.target.value })}
                className="w-24 rounded border border-[#E4D5BE] bg-white px-2 py-1 text-right font-mono text-sm focus:border-[#A67C3D] focus:ring-0"
              />
            </td>
            <td className="px-4 py-2 text-right">
              <button
                type="button"
                onClick={() => onSaveVariant(item.id, v.id)}
                className="rounded border border-[#432A15] px-3 py-1 text-xs font-bold uppercase text-[#432A15] hover:bg-[#432A15] hover:text-white"
              >
                {savedKey === `v-${v.id}` ? 'Saved' : 'Save'}
              </button>
            </td>
          </tr>
        ))}
    </>
  );
}
