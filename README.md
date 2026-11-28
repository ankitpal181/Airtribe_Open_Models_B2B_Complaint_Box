# 🧴 Fragrances — Retailer Complaint Portal

A lightweight React + Vite app that lets retailers raise complaints against their perfume wholesale orders — no login required.

---

## User Flow

```
Orders List  →  Complaint Form  →  Ticket Confirmation
```

1. **Orders** — fetches past orders from the backend and lists them.
2. **Complaint** — retailer picks a complaint type and describes the issue.
3. **Confirmation** — ticket ID returned from the backend is displayed.

---

## Tech Stack

| Layer | Choice |
|---|---|
| Framework | React (Vite) |
| Styling | Vanilla CSS (inline styles, CSS variables) |
| API | Fetch — centralised in `src/api.js` |
| Backend | FastAPI in [`backend/`](backend/README.md) |

---

## Project Structure

```
src/
├── api.js          # API service layer (GET /orders, POST /orders/:id/complaints)
├── App.jsx         # All 3 steps in a single component file
└── index.css       # Base styles / design tokens
```

---

## API Endpoints & Schemas

> 📄 **Full OpenAPI 3.0 Specification:** [`openapi.yaml`](file:///Users/ankitpal/Desktop/Loop/Airtribe/openapi.yaml) (importable in Swagger UI / Postman)  
> 📖 **API Contract & Schema Guide:** [`API_CONTRACT.md`](file:///Users/ankitpal/Desktop/Loop/Airtribe/API_CONTRACT.md)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/orders` | Returns list of past orders for the retailer |
| `POST` | `/orders/{order_id}/complaints` | Raises a new complaint ticket |
| `GET` | `/complaints` | Fetches filtered complaints for analytics |

**POST `/orders/{order_id}/complaints` body:**
```json
{
  "type": "damaged",
  "description": "3 bottles were broken on arrival."
}
```

---

## Getting Started

### 1. Install dependencies
```bash
npm install
```

### 2. Configure the backend URL

Start FastAPI using the [backend setup instructions](backend/README.md). The Vite dev server uses `http://localhost:8000` by default. To use a different API URL, create a `.env` file with `VITE_API_BASE_URL` set to that URL.

### 3. Run the dev server
```bash
npm run dev
```

App runs at **http://localhost:5173**

### 4. Build for production
```bash
npm run build
```

---

## Complaint Types

- Wrong Product Delivered
- Damaged / Broken Bottle
- Missing / Short Shipment
- Near-Expiry Product
- Authenticity Concern
- Late Delivery
- Other
