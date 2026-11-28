const BASE_URL = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:8000' : '');

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, options);

  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(error.detail || error.message || `Request failed: ${res.status}`);
  }

  return res.json();
}

/** GET /orders — fetch the retailer's past orders */
export const getOrders = () => request('/orders');

/** POST /orders/{orderId}/complaints — raise a new complaint ticket */
export const postComplaint = ({ orderId, ...rest }) =>
  request(`/orders/${orderId}/complaints`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(rest),
  });

/**
 * GET /complaints — fetch all complaints (wholesaler analytics view)
 * Supported filters: from, to, category, product, customerId
 */
export const getComplaints = (filters = {}) => {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => { if (v) params.set(k, v); });
  const qs = params.toString();
  return request(`/complaints${qs ? `?${qs}` : ''}`);
};
