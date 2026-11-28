import { useState, useEffect } from 'react';
import { getOrders, postComplaint } from './api';
import AnalyticsPage from './AnalyticsPage';

const COMPLAINT_TYPES = [
  { value: 'wrong_product',   label: 'Wrong Product Delivered' },
  { value: 'damaged',        label: 'Damaged / Broken Bottle' },
  { value: 'short_shipment', label: 'Missing / Short Shipment' },
  { value: 'near_expiry',    label: 'Near-Expiry Product' },
  { value: 'authenticity',   label: 'Authenticity Concern' },
  { value: 'late_delivery',  label: 'Late Delivery' },
  { value: 'other',          label: 'Other' },
];

// ─── Shared styles ───────────────────────────────────────────────────────────
const s = {
  page: {
    maxWidth: 680,
    margin: '0 auto',
    padding: '32px 16px',
  },
  card: {
    background: '#fff',
    borderRadius: 16,
    padding: '28px 24px',
    boxShadow: '0 2px 12px rgba(0,0,0,0.07)',
    border: '1px solid #ece9f8',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    marginBottom: 24,
  },
  h1: {
    fontSize: '1.25rem',
    fontWeight: 700,
    color: '#1a1733',
  },
  label: {
    fontSize: '0.75rem',
    fontWeight: 600,
    color: '#7c6fa0',
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
  },
  btn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '10px 22px',
    borderRadius: 10,
    fontWeight: 600,
    fontSize: '0.9rem',
    cursor: 'pointer',
    border: 'none',
    transition: 'opacity 0.15s, transform 0.15s',
  },
  btnPrimary: {
    background: '#6d28d9',
    color: '#fff',
  },
  btnGhost: {
    background: 'transparent',
    color: '#6d28d9',
    border: '1.5px solid #6d28d9',
  },
};

// ─── Stepper ─────────────────────────────────────────────────────────────────
function Stepper({ step }) {
  const steps = ['Orders', 'Complaint', 'Done'];
  return (
    <div style={{ display: 'flex', alignItems: 'center', marginBottom: 28 }}>
      {steps.map((name, i) => {
        const active = i === step;
        const done = i < step;
        return (
          <div key={name} style={{ display: 'flex', alignItems: 'center', flex: i < steps.length - 1 ? 1 : 'none' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              <div style={{
                width: 32, height: 32, borderRadius: '50%',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 700, fontSize: '0.85rem',
                background: done ? '#6d28d9' : active ? '#6d28d9' : '#ece9f8',
                color: done || active ? '#fff' : '#9b8fc4',
                transition: 'all 0.3s',
              }}>
                {done ? '✓' : i + 1}
              </div>
              <span style={{
                fontSize: '0.7rem', fontWeight: active ? 600 : 400,
                color: active ? '#6d28d9' : '#9b8fc4',
                whiteSpace: 'nowrap',
              }}>{name}</span>
            </div>
            {i < steps.length - 1 && (
              <div style={{
                flex: 1, height: 2, margin: '0 8px', marginBottom: 18,
                background: done ? '#6d28d9' : '#ece9f8',
                transition: 'background 0.3s',
              }} />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Step 1: Orders ───────────────────────────────────────────────────────────
function StepOrders({ onSelect }) {
  const [hovered, setHovered] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    getOrders()
      .then(setOrders)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div style={s.page}>
      <div style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
          <span style={{ fontSize: '1.4rem' }}>🧴</span>
          <h1 style={{ ...s.h1, fontSize: '1.4rem' }}>Raise a Complaint</h1>
        </div>
        <p style={{ color: '#7c6fa0', fontSize: '0.875rem' }}>
          Select the order you&apos;d like to raise a complaint for.
        </p>
      </div>

      <Stepper step={0} />

      {/* Loading skeletons */}
      {loading && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {[1, 2, 3].map((n) => (
            <div key={n} style={{
              ...s.card, padding: '18px 20px', background: '#fff',
              animation: 'pulse 1.4s ease-in-out infinite',
            }}>
              <div style={{ height: 14, width: '40%', borderRadius: 6, background: '#ece9f8', marginBottom: 10 }} />
              <div style={{ height: 10, width: '25%', borderRadius: 6, background: '#f3f1fc', marginBottom: 14 }} />
              <div style={{ height: 10, width: '70%', borderRadius: 6, background: '#f3f1fc' }} />
            </div>
          ))}
          <style>{`@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.5} }`}</style>
        </div>
      )}

      {/* Error state */}
      {!loading && error && (
        <div style={{
          padding: '16px 18px', borderRadius: 10,
          background: 'rgba(239,68,68,0.07)', color: '#dc2626',
          border: '1px solid rgba(239,68,68,0.2)', fontSize: '0.875rem',
        }}>
          ⚠️ Could not load orders: {error}
          <button onClick={() => { setError(null); setLoading(true); getOrders().then(setOrders).catch((e) => setError(e.message)).finally(() => setLoading(false)); }}
            style={{ marginLeft: 12, fontWeight: 600, background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', textDecoration: 'underline' }}>
            Retry
          </button>
        </div>
      )}

      {/* Orders list */}
      {!loading && !error && (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {orders.map((order) => (
          <button
            key={order.id}
            id={`order-${order.id}`}
            onMouseEnter={() => setHovered(order.id)}
            onMouseLeave={() => setHovered(null)}
            onClick={() => onSelect(order)}
            style={{
              ...s.card,
              width: '100%',
              textAlign: 'left',
              cursor: 'pointer',
              border: hovered === order.id ? '1.5px solid #6d28d9' : '1.5px solid #ece9f8',
              transform: hovered === order.id ? 'translateY(-1px)' : 'none',
              transition: 'all 0.2s ease',
              boxShadow: hovered === order.id ? '0 6px 20px rgba(109,40,217,0.12)' : '0 2px 12px rgba(0,0,0,0.06)',
              padding: '18px 20px',
              background: 'none',
            }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#1a1733', marginBottom: 4 }}>
                  {order.id}
                </div>
                <div style={{ fontSize: '0.78rem', color: '#7c6fa0', marginBottom: 10 }}>
                  📅 {order.date}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {order.items.map((item) => (
                    <div key={item} style={{ fontSize: '0.8rem', color: '#3d3561' }}>• {item}</div>
                  ))}
                </div>
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: 16 }}>
                <div style={{ fontWeight: 700, color: '#6d28d9', fontSize: '1rem' }}>{order.total}</div>
                <span style={{
                  display: 'inline-block', marginTop: 6,
                  padding: '2px 10px', borderRadius: 99,
                  fontSize: '0.7rem', fontWeight: 600,
                  background: 'rgba(16,185,129,0.1)', color: '#059669',
                  border: '1px solid rgba(16,185,129,0.25)',
                }}>✓ {order.status}</span>
              </div>
            </div>
            {hovered === order.id && (
              <div style={{
                marginTop: 12, paddingTop: 12,
                borderTop: '1px solid #ece9f8',
                fontSize: '0.78rem', color: '#6d28d9', fontWeight: 600,
              }}>
                Click to raise complaint →
              </div>
            )}
          </button>
        ))}
      </div>
      )}
    </div>
  );
}

// ─── Step 2: Complaint Form ───────────────────────────────────────────────────
function StepComplaint({ order, onBack, onSubmit }) {
  const [type, setType] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!type) { setError('Please select a complaint type.'); return; }
    if (description.trim().length < 10) { setError('Please describe the issue (at least 10 characters).'); return; }
    setError('');
    setSubmitting(true);
    try {
      const result = await postComplaint({ orderId: order.id, type, description });
      onSubmit({ type, description, ticket: result });
    } catch (err) {
      setError(`Failed to raise ticket: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={s.page}>
      <div style={{ marginBottom: 20 }}>
        <button
          id="back-to-orders"
          onClick={onBack}
          style={{ background: 'none', border: 'none', color: '#6d28d9', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer', padding: 0, marginBottom: 12 }}>
          ← Back to Orders
        </button>
        <h1 style={s.h1}>Complaint Details</h1>
        <p style={{ color: '#7c6fa0', fontSize: '0.875rem', marginTop: 4 }}>
          Order <strong style={{ color: '#1a1733' }}>{order.id}</strong> · {order.date}
        </p>
      </div>

      <Stepper step={1} />

      <form onSubmit={handleSubmit} style={{ ...s.card, display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Complaint Type */}
        <div>
          <label style={{ ...s.label, display: 'block', marginBottom: 10 }}>
            Complaint Type *
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {COMPLAINT_TYPES.map((ct) => (
              <label
                key={ct.value}
                htmlFor={`type-${ct.value}`}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '10px 14px', borderRadius: 10, cursor: 'pointer',
                  border: type === ct.value ? '1.5px solid #6d28d9' : '1.5px solid #ece9f8',
                  background: type === ct.value ? 'rgba(109,40,217,0.06)' : '#f9f8ff',
                  transition: 'all 0.15s',
                  fontSize: '0.82rem', fontWeight: 500, color: '#1a1733',
                }}>
                <input
                  type="radio" id={`type-${ct.value}`} name="complaintType"
                  value={ct.value}
                  checked={type === ct.value}
                  onChange={() => { setType(ct.value); setError(''); }}
                  style={{ accentColor: '#6d28d9' }}
                />
                {ct.label}
              </label>
            ))}
          </div>
        </div>

        {/* Description */}
        <div>
          <label htmlFor="description" style={{ ...s.label, display: 'block', marginBottom: 8 }}>
            Describe the Issue *
          </label>
          <textarea
            id="description"
            value={description}
            onChange={(e) => { setDescription(e.target.value); setError(''); }}
            placeholder="Explain the problem with this order — e.g. 3 bottles of Dior Sauvage were missing from the delivery box…"
            rows={4}
            style={{
              width: '100%', padding: '12px 14px',
              border: '1.5px solid #ece9f8', borderRadius: 10,
              fontFamily: 'Inter, sans-serif', fontSize: '0.875rem',
              color: '#1a1733', background: '#f9f8ff', resize: 'vertical',
              outline: 'none', transition: 'border-color 0.15s',
            }}
            onFocus={(e) => { e.target.style.borderColor = '#6d28d9'; }}
            onBlur={(e) => { e.target.style.borderColor = '#ece9f8'; }}
          />
          <div style={{ fontSize: '0.72rem', color: '#9b8fc4', marginTop: 4, textAlign: 'right' }}>
            {description.length} chars
          </div>
        </div>

        {/* Error */}
        {error && (
          <div style={{
            padding: '10px 14px', borderRadius: 8,
            background: 'rgba(239,68,68,0.08)', color: '#dc2626',
            fontSize: '0.82rem', fontWeight: 500,
            border: '1px solid rgba(239,68,68,0.2)',
          }}>
            ⚠️ {error}
          </div>
        )}

        {/* Submit */}
        <button
          type="submit"
          id="submit-complaint"
          disabled={submitting}
          style={{ ...s.btn, ...s.btnPrimary, justifyContent: 'center', opacity: submitting ? 0.7 : 1 }}>
          {submitting ? 'Submitting…' : 'Raise Ticket →'}
        </button>
      </form>
    </div>
  );
}

// ─── Step 3: Confirmation ─────────────────────────────────────────────────────
function StepDone({ order, complaint, onReset }) {
  const ticketId = complaint.ticket?.id || complaint.ticket?.ticketId || `TKT-${Date.now().toString().slice(-6)}`;
  const typeLabel = COMPLAINT_TYPES.find((c) => c.value === complaint.type)?.label || complaint.type;

  return (
    <div style={s.page}>
      <Stepper step={2} />

      <div style={{ ...s.card, textAlign: 'center', padding: '40px 32px' }}>
        {/* Success icon */}
        <div style={{
          width: 72, height: 72, borderRadius: '50%',
          background: 'rgba(16,185,129,0.1)', border: '2px solid rgba(16,185,129,0.3)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: '2rem', margin: '0 auto 20px',
        }}>✅</div>

        <h2 style={{ fontSize: '1.3rem', fontWeight: 700, color: '#1a1733', marginBottom: 8 }}>
          Ticket Raised Successfully
        </h2>
        <p style={{ color: '#7c6fa0', fontSize: '0.875rem', marginBottom: 28 }}>
          Our team will review your complaint and get back within 24–48 hours.
        </p>

        {/* Ticket summary */}
        <div style={{
          background: '#f9f8ff', border: '1.5px solid #ece9f8',
          borderRadius: 12, padding: '20px', textAlign: 'left', marginBottom: 28,
        }}>
          {[
            { label: 'Ticket ID', value: ticketId },
            { label: 'Order', value: order.id },
            { label: 'Complaint Type', value: typeLabel },
            { label: 'Status', value: 'Under Review' },
          ].map(({ label, value }) => (
            <div key={label} style={{
              display: 'flex', justifyContent: 'space-between',
              padding: '8px 0', borderBottom: '1px solid #ece9f8',
              fontSize: '0.84rem',
            }}>
              <span style={{ color: '#7c6fa0', fontWeight: 500 }}>{label}</span>
              <span style={{ color: '#1a1733', fontWeight: 600 }}>{value}</span>
            </div>
          ))}
          <div style={{ padding: '10px 0 0', fontSize: '0.82rem' }}>
            <span style={{ color: '#7c6fa0', fontWeight: 500 }}>Description</span>
            <p style={{ color: '#3d3561', marginTop: 4 }}>{complaint.description}</p>
          </div>
        </div>

        <button
          id="raise-another"
          onClick={onReset}
          style={{ ...s.btn, ...s.btnGhost, margin: '0 auto' }}>
          ← Raise Another Complaint
        </button>
      </div>
    </div>
  );
}

// ─── App Shell ────────────────────────────────────────────────────────────────
export default function App() {
  const [page, setPage] = useState('retailer'); // 'retailer' | 'analytics'
  const [step, setStep] = useState(0);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [complaint, setComplaint] = useState(null);

  const handleSelectOrder = (order) => { setSelectedOrder(order); setStep(1); };
  const handleSubmit = (data) => { setComplaint(data); setStep(2); };
  const handleReset = () => { setStep(0); setSelectedOrder(null); setComplaint(null); };

  const tabStyle = (active) => ({
    padding: '6px 16px', borderRadius: 8, fontWeight: 600, fontSize: '0.82rem',
    cursor: 'pointer', border: 'none', transition: 'all 0.15s',
    background: active ? '#6d28d9' : 'transparent',
    color: active ? '#fff' : '#7c6fa0',
  });

  return (
    <>
      {/* Top bar */}
      <header style={{
        background: '#fff', borderBottom: '1px solid #ece9f8',
        padding: '0 24px', height: 56,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        position: 'sticky', top: 0, zIndex: 10,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: '1.3rem' }}>🧴</span>
          <span style={{ fontWeight: 700, fontSize: '1rem', color: '#1a1733' }}>Fragrances</span>
          <span style={{
            fontSize: '0.68rem', fontWeight: 600, color: '#6d28d9',
            background: 'rgba(109,40,217,0.08)', padding: '2px 8px',
            borderRadius: 99, border: '1px solid rgba(109,40,217,0.2)',
          }}>Wholesale</span>
        </div>

        {/* Page tabs */}
        <div style={{ display: 'flex', gap: 4, background: '#f5f4fa', padding: 4, borderRadius: 10 }}>
          <button id="tab-retailer" onClick={() => setPage('retailer')} style={tabStyle(page === 'retailer')}>
            🛒 Raise Complaint
          </button>
          <button id="tab-analytics" onClick={() => setPage('analytics')} style={tabStyle(page === 'analytics')}>
            📊 Analytics
          </button>
        </div>
      </header>

      {/* Pages */}
      {page === 'retailer' && (
        <>
          {step === 0 && <StepOrders onSelect={handleSelectOrder} />}
          {step === 1 && <StepComplaint order={selectedOrder} onBack={() => setStep(0)} onSubmit={handleSubmit} />}
          {step === 2 && <StepDone order={selectedOrder} complaint={complaint} onReset={handleReset} />}
        </>
      )}
      {page === 'analytics' && <AnalyticsPage />}
    </>
  );
}
