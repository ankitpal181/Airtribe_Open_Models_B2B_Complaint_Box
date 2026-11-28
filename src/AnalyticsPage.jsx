import { useState, useEffect, useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  LineChart, Line, PieChart, Pie, Cell, CartesianGrid, Legend,
} from 'recharts';
import { getComplaints } from './api';

// ─── Helpers ─────────────────────────────────────────────────────────────────
const CATEGORY_LABELS = {
  wrong_product: 'Wrong Product',
  damaged: 'Damaged',
  short_shipment: 'Short Shipment',
  near_expiry: 'Near Expiry',
  authenticity: 'Authenticity',
  late_delivery: 'Late Delivery',
  other: 'Other',
};

const CHART_COLORS = ['#6d28d9', '#a78bfa', '#d4a017', '#10b981', '#3b82f6', '#f59e0b', '#ef4444'];

// ─── Helpers ─────────────────────────────────────────────────────────────────
const inputStyle = {
  padding: '8px 12px', borderRadius: 8, border: '1.5px solid #ece9f8',
  fontFamily: 'Inter, sans-serif', fontSize: '0.84rem', color: '#1a1733',
  background: '#fff', outline: 'none', width: '100%',
};

const cardStyle = {
  background: '#fff', borderRadius: 14, padding: '20px 20px 16px',
  border: '1px solid #ece9f8', boxShadow: '0 2px 10px rgba(0,0,0,0.05)',
};

function StatCard({ label, value, sub }) {
  return (
    <div style={cardStyle}>
      <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#7c6fa0', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: '1.9rem', fontWeight: 700, color: '#1a1733', lineHeight: 1 }}>{value}</div>
      {sub && <div style={{ fontSize: '0.75rem', color: '#7c6fa0', marginTop: 5 }}>{sub}</div>}
    </div>
  );
}

function ChartCard({ title, children }) {
  return (
    <div style={cardStyle}>
      <div style={{ fontWeight: 600, fontSize: '0.9rem', color: '#1a1733', marginBottom: 16 }}>{title}</div>
      {children}
    </div>
  );
}

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: '#fff', border: '1px solid #ece9f8', borderRadius: 8, padding: '8px 12px', fontSize: '0.8rem', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}>
      <div style={{ fontWeight: 600, color: '#1a1733', marginBottom: 2 }}>{label}</div>
      <div style={{ color: '#6d28d9' }}>{payload[0].value} complaint{payload[0].value !== 1 ? 's' : ''}</div>
    </div>
  );
};

// ─── Main Analytics Page ──────────────────────────────────────────────────────
export default function AnalyticsPage() {
  const [filters, setFilters] = useState({ from: '', to: '', category: '', product: '', customerId: '' });
  const [applied, setApplied] = useState({ from: '', to: '', category: '', product: '', customerId: '' });
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchData = (activeFilters) => {
    setLoading(true);
    setError(null);
    getComplaints(activeFilters)
      .then((data) => {
        setComplaints(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        setComplaints([]);
        setError(err.message);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchData(applied); }, []);

  const handleApply = () => { setApplied({ ...filters }); fetchData(filters); };
  const handleReset = () => {
    const empty = { from: '', to: '', category: '', product: '', customerId: '' };
    setFilters(empty); setApplied(empty); fetchData(empty);
  };

  // ── Filtered list ────────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    return complaints.filter((c) => {
      if (applied.from && c.date < applied.from) return false;
      if (applied.to && c.date > applied.to) return false;
      if (applied.category && c.category !== applied.category) return false;
      if (applied.product && !c.product.toLowerCase().includes(applied.product.toLowerCase())) return false;
      if (applied.customerId && !c.customerId.toLowerCase().includes(applied.customerId.toLowerCase())) return false;
      return true;
    });
  }, [complaints, applied]);

  // ── Chart data ───────────────────────────────────────────────────────────
  const byCategory = useMemo(() => {
    const map = {};
    filtered.forEach((c) => { map[c.category] = (map[c.category] || 0) + 1; });
    return Object.entries(map)
      .map(([k, v]) => ({ name: CATEGORY_LABELS[k] || k, count: v }))
      .sort((a, b) => b.count - a.count);
  }, [filtered]);

  const byProduct = useMemo(() => {
    const map = {};
    filtered.forEach((c) => { map[c.product] = (map[c.product] || 0) + 1; });
    return Object.entries(map)
      .map(([k, v]) => ({ name: k, count: v }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [filtered]);

  const byCustomer = useMemo(() => {
    const map = {};
    filtered.forEach((c) => { map[c.customerName || c.customerId] = (map[c.customerName || c.customerId] || 0) + 1; });
    return Object.entries(map)
      .map(([k, v]) => ({ name: k, count: v }))
      .sort((a, b) => b.count - a.count);
  }, [filtered]);

  const byMonth = useMemo(() => {
    const map = {};
    filtered.forEach((c) => {
      const m = c.date?.slice(0, 7);
      if (m) map[m] = (map[m] || 0) + 1;
    });
    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => ({ name: new Date(k + '-01').toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }), count: v }));
  }, [filtered]);

  const topProduct = byProduct[0]?.name || '—';
  const topCategory = byCategory[0]?.name || '—';
  const topCustomer = byCustomer[0]?.name || '—';

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: '28px 16px' }}>

      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: '1.3rem', fontWeight: 700, color: '#1a1733' }}>Complaints Analytics</h1>
        <p style={{ color: '#7c6fa0', fontSize: '0.875rem', marginTop: 4 }}>
          Filter and visualise complaint trends across products, categories, customers and time.
        </p>
        {error && (
          <div style={{ marginTop: 12, padding: '10px 14px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 8, fontSize: '0.82rem', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span>⚠️ Failed to fetch complaints: {error}</span>
            <button onClick={() => fetchData(applied)} style={{ background: 'none', border: 'none', color: '#dc2626', fontWeight: 600, cursor: 'pointer', textDecoration: 'underline' }}>Retry</button>
          </div>
        )}
      </div>

      {/* ── Filters ── */}
      <div style={{ ...cardStyle, marginBottom: 24 }}>
        <div style={{ fontWeight: 600, fontSize: '0.85rem', color: '#1a1733', marginBottom: 14 }}>🔍 Filters</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 12 }}>
          <div>
            <label style={{ fontSize: '0.72rem', fontWeight: 600, color: '#7c6fa0', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: 5 }}>From</label>
            <input id="filter-from" type="date" value={filters.from}
              onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))}
              style={inputStyle} />
          </div>
          <div>
            <label style={{ fontSize: '0.72rem', fontWeight: 600, color: '#7c6fa0', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: 5 }}>To</label>
            <input id="filter-to" type="date" value={filters.to}
              onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))}
              style={inputStyle} />
          </div>
          <div>
            <label style={{ fontSize: '0.72rem', fontWeight: 600, color: '#7c6fa0', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: 5 }}>Category</label>
            <select id="filter-category" value={filters.category}
              onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
              style={{ ...inputStyle, cursor: 'pointer' }}>
              <option value="">All categories</option>
              {Object.entries(CATEGORY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.72rem', fontWeight: 600, color: '#7c6fa0', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: 5 }}>Product</label>
            <input id="filter-product" type="text" placeholder="Search product…" value={filters.product}
              onChange={(e) => setFilters((f) => ({ ...f, product: e.target.value }))}
              style={inputStyle} />
          </div>
          <div>
            <label style={{ fontSize: '0.72rem', fontWeight: 600, color: '#7c6fa0', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: 5 }}>Customer ID</label>
            <input id="filter-customer" type="text" placeholder="e.g. RTL-04821" value={filters.customerId}
              onChange={(e) => setFilters((f) => ({ ...f, customerId: e.target.value }))}
              style={inputStyle} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
          <button id="apply-filters" onClick={handleApply}
            style={{ padding: '8px 20px', borderRadius: 8, background: '#6d28d9', color: '#fff', fontWeight: 600, fontSize: '0.85rem', border: 'none', cursor: 'pointer' }}>
            Apply Filters
          </button>
          <button id="reset-filters" onClick={handleReset}
            style={{ padding: '8px 16px', borderRadius: 8, background: 'transparent', color: '#7c6fa0', fontWeight: 500, fontSize: '0.85rem', border: '1.5px solid #ece9f8', cursor: 'pointer' }}>
            Reset
          </button>
        </div>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 0', color: '#7c6fa0', fontSize: '0.875rem' }}>
          Loading complaints…
        </div>
      ) : (
        <>
          {/* ── Stat Cards ── */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 14, marginBottom: 24 }}>
            <StatCard label="Total Complaints" value={filtered.length} />
            <StatCard label="Top Product" value={topProduct.split(' ').slice(0, 2).join(' ')} sub={topProduct} />
            <StatCard label="Top Category" value={topCategory} />
            <StatCard label="Most Complaints From" value={topCustomer.split(' ')[0]} sub={topCustomer} />
          </div>

          {/* ── Charts Grid ── */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(460px, 1fr))', gap: 16 }}>

            {/* By Category — Pie */}
            <ChartCard title="Complaints by Category">
              {byCategory.length === 0
                ? <p style={{ color: '#9b8fc4', fontSize: '0.82rem' }}>No data</p>
                : (
                  <ResponsiveContainer width="100%" height={240}>
                    <PieChart>
                      <Pie data={byCategory} dataKey="count" nameKey="name" cx="50%" cy="50%" outerRadius={90} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                        {byCategory.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                      </Pie>
                      <Tooltip formatter={(v) => [`${v} complaints`]} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                )}
            </ChartCard>

            {/* By Month — Line */}
            <ChartCard title="Complaints Over Time (by Month)">
              {byMonth.length === 0
                ? <p style={{ color: '#9b8fc4', fontSize: '0.82rem' }}>No data</p>
                : (
                  <ResponsiveContainer width="100%" height={240}>
                    <LineChart data={byMonth}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0edf8" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#7c6fa0' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#7c6fa0' }} width={28} />
                      <Tooltip content={<CustomTooltip />} />
                      <Line type="monotone" dataKey="count" stroke="#6d28d9" strokeWidth={2.5} dot={{ r: 4, fill: '#6d28d9' }} activeDot={{ r: 6 }} />
                    </LineChart>
                  </ResponsiveContainer>
                )}
            </ChartCard>

            {/* By Product — Bar */}
            <ChartCard title="Complaints by Product (Top 8)">
              {byProduct.length === 0
                ? <p style={{ color: '#9b8fc4', fontSize: '0.82rem' }}>No data</p>
                : (
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={byProduct} layout="vertical" margin={{ left: 8 }}>
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#7c6fa0' }} />
                      <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 10, fill: '#3d3561' }} />
                      <Tooltip content={<CustomTooltip />} />
                      <Bar dataKey="count" fill="#6d28d9" radius={[0, 4, 4, 0]}>
                        {byProduct.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
            </ChartCard>

            {/* By Customer — Bar */}
            <ChartCard title="Complaints by Customer">
              {byCustomer.length === 0
                ? <p style={{ color: '#9b8fc4', fontSize: '0.82rem' }}>No data</p>
                : (
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={byCustomer}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0edf8" />
                      <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#3d3561' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#7c6fa0' }} width={28} />
                      <Tooltip content={<CustomTooltip />} />
                      <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                        {byCustomer.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
            </ChartCard>
          </div>

          {/* ── Complaints Table ── */}
          <div style={{ ...cardStyle, marginTop: 20 }}>
            <div style={{ fontWeight: 600, fontSize: '0.9rem', color: '#1a1733', marginBottom: 14 }}>
              Complaints ({filtered.length})
            </div>
            {filtered.length === 0
              ? <p style={{ color: '#9b8fc4', fontSize: '0.85rem' }}>No complaints match the current filters.</p>
              : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                    <thead>
                      <tr style={{ borderBottom: '1.5px solid #ece9f8' }}>
                        {['Ticket ID', 'Order ID', 'Customer', 'Product', 'Category', 'Date'].map((h) => (
                          <th key={h} style={{ textAlign: 'left', padding: '6px 10px', color: '#7c6fa0', fontWeight: 600, fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((c, i) => (
                        <tr key={c.id} style={{ borderBottom: '1px solid #f5f4fa', background: i % 2 === 0 ? '#fff' : '#faf9ff' }}>
                          <td style={{ padding: '8px 10px', fontWeight: 600, color: '#6d28d9' }}>{c.id}</td>
                          <td style={{ padding: '8px 10px', color: '#3d3561' }}>{c.orderId}</td>
                          <td style={{ padding: '8px 10px', color: '#3d3561' }}>{c.customerName || c.customerId}</td>
                          <td style={{ padding: '8px 10px', color: '#3d3561' }}>{c.product}</td>
                          <td style={{ padding: '8px 10px' }}>
                            <span style={{ background: 'rgba(109,40,217,0.08)', color: '#6d28d9', padding: '2px 8px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 600 }}>
                              {CATEGORY_LABELS[c.category] || c.category}
                            </span>
                          </td>
                          <td style={{ padding: '8px 10px', color: '#7c6fa0' }}>{c.date}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
          </div>
        </>
      )}
    </div>
  );
}
