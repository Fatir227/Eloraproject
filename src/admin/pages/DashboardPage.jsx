import { useEffect, useState } from 'react';
import { apiFetch } from '../api';

function formatMoney(n) {
  return `INR ${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
}

export default function DashboardPage() {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [metric, setMetric] = useState('sales'); // 'sales' | 'orders'
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setError('');
    apiFetch(`/api/admin/dashboard?month=${month}`)
      .then((res) => { if (active) setData(res); })
      .catch((err) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [month]);

  const series = data?.dailySeries || [];
  const maxSeries = Math.max(...series.map((d) => d[metric] || 0), 1);
  const catSales = data?.salesByCategory || [];
  const maxCat = Math.max(...catSales.map((c) => c.sales || 0), 1);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">Dashboard</h1>
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="rounded border border-[#E4D5BE] bg-white px-3 py-1.5 text-sm focus:border-[#A67C3D] focus:ring-0"
        />
      </div>

      {error && (
        <p className="rounded border border-[#E7BEB6] bg-[#FBECE9] px-3 py-2 text-xs text-[#963A2A]">{error}</p>
      )}

      {/* Exact Requested Counts & Totals Only */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded border border-[#E4D5BE] bg-[#FFFDF9] p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#6E553D]">Total Orders</p>
          <p className="mt-1 font-display text-3xl font-semibold">{data?.ordersCount?.total ?? 0}</p>
          <p className="mt-1 text-xs text-[#6E553D]">
            New: <strong>{data?.ordersCount?.new ?? 0}</strong> · Shipped: <strong>{data?.ordersCount?.shipped ?? 0}</strong>
          </p>
        </div>
        <div className="rounded border border-[#E4D5BE] bg-[#FFFDF9] p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#6E553D]">Daily (Today)</p>
          <p className="mt-1 font-display text-3xl font-semibold">{formatMoney(data?.daily?.sales)}</p>
          <p className="mt-1 text-xs text-[#6E553D]">{data?.daily?.orders ?? 0} orders</p>
        </div>
        <div className="rounded border border-[#E4D5BE] bg-[#FFFDF9] p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#6E553D]">Monthly ({month})</p>
          <p className="mt-1 font-display text-3xl font-semibold">{formatMoney(data?.monthly?.sales)}</p>
          <p className="mt-1 text-xs text-[#6E553D]">{data?.monthly?.orders ?? 0} orders</p>
        </div>
      </div>

      {/* Orders / Sales Over Time (daily granularity, filterable by month) */}
      <div className="rounded border border-[#E4D5BE] bg-[#FFFDF9] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-semibold">Orders / Sales Over Time ({month})</h2>
          <div className="flex gap-1">
            {['sales', 'orders'].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMetric(m)}
                className={`rounded px-3 py-1 text-xs font-bold uppercase ${
                  metric === m ? 'bg-[#432A15] text-white' : 'border border-[#E4D5BE] text-[#6E553D]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
        {series.length === 0 ? (
          <p className="py-10 text-center text-xs text-[#6E553D]">No data for {month}.</p>
        ) : (
          <div className="flex h-48 items-end gap-1.5 overflow-x-auto border-b border-[#E4D5BE] pb-2 pt-4">
            {series.map((d) => {
              const pct = Math.max(4, Math.round(((d[metric] || 0) / maxSeries) * 100));
              return (
                <div key={d.date} className="flex min-w-[26px] flex-1 flex-col items-center gap-1" title={`${d.date}: ${metric === 'sales' ? formatMoney(d.sales) : `${d.orders} orders`}`}>
                  <div className="w-full max-w-[32px] rounded-t bg-[#A67C3D]" style={{ height: `${pct}%` }} />
                  <span className="text-[10px] text-[#6E553D]">{d.date.slice(8)}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Sales by Category (simple bar chart) */}
      <div className="rounded border border-[#E4D5BE] bg-[#FFFDF9] p-5">
        <h2 className="mb-4 font-display text-xl font-semibold">Sales by Category ({month})</h2>
        {catSales.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#6E553D]">No category sales for {month}.</p>
        ) : (
          <div className="space-y-3">
            {catSales.map((c) => {
              const pct = Math.max(2, Math.round(((c.sales || 0) / maxCat) * 100));
              return (
                <div key={c.category}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="capitalize font-semibold">{c.category}</span>
                    <span>{formatMoney(c.sales)}</span>
                  </div>
                  <div className="h-3 w-full rounded bg-[#F2E4CE]">
                    <div className="h-3 rounded bg-[#432A15]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
