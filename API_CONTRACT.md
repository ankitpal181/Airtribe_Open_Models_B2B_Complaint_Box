# 🧴 Fragrances API Contract & Schema

> **OpenAPI 3.0 file:** [`openapi.yaml`](file:///Users/ankitpal/Desktop/Loop/Airtribe/openapi.yaml) is available in the root directory and can be imported into Swagger UI, Postman, or API mock servers.

This document describes all API endpoints, request schemas, response schemas, enum types, and error structures expected by the **Fragrances** frontend.

---

## Base URL & Configuration

| Environment | Base URL |
|---|---|
| Development | `http://localhost:3001` (or configured via `VITE_API_BASE_URL`) |
| Production | Configured via `VITE_API_BASE_URL` |

Frontend requests pass `Content-Type: application/json`.

---

## Overview of Endpoints

| Method | Endpoint | Description | Consumed By |
|---|---|---|---|
| `GET` | `/orders` | Fetch list of retailer orders | Retailer Complaint flow (Step 1) |
| `POST` | `/orders/{order_id}/complaints` | Raise a complaint ticket for an order | Retailer Complaint flow (Step 2) |
| `GET` | `/complaints` | Filterable list of complaints | Wholesaler Analytics Page |

---

## 1. GET `/orders`

Fetches past orders to display on the retailer's complaint portal.

### Query Parameters
| Parameter | Type | Required | Description |
|---|---|---|---|
| `customerId` | `string` | Optional | Retailer ID (e.g. `RTL-04821`), if not identified by session/token |

### Response (`200 OK`)
An array of `Order` objects:

```json
[
  {
    "id": "ORD-20241041",
    "date": "2026-11-20",
    "total": "₹1,24,500",
    "status": "Delivered",
    "items": [
      "Chanel No.5 EDP 100ml (x10)",
      "Dior Sauvage EDT 60ml (x20)"
    ]
  },
  {
    "id": "ORD-20241029",
    "date": "2026-11-12",
    "total": "₹78,200",
    "status": "Delivered",
    "items": [
      "Gucci Bloom EDP 50ml (x15)"
    ]
  }
]
```

### Order Field Definitions
| Field | Type | Description |
|---|---|---|
| `id` | `string` | **Required.** Order reference code (e.g., `"ORD-20241041"`) |
| `date` | `string` | **Required.** Order date in `YYYY-MM-DD` format |
| `total` | `string` | **Required.** Formatted currency string (e.g., `"₹1,24,500"`) |
| `status` | `string` | **Required.** Order delivery status (e.g., `"Delivered"`) |
| `items` | `string[]` | **Required.** Array of product summary strings with quantities |

---

## 2. POST `/orders/{order_id}/complaints`

Submits a new complaint ticket against a specific order.

### Path Parameters
| Parameter | Type | Required | Description |
|---|---|---|---|
| `order_id` | `string` | Yes | Target order ID (e.g. `ORD-20241041`) |

### Request Body Schema
```json
{
  "type": "damaged",
  "description": "3 bottles of Dior Sauvage EDT arrived shattered inside box #2."
}
```

### Request Fields
| Field | Type | Constraints | Description |
|---|---|---|---|
| `type` | `string` (enum) | **Required.** One of allowed categories (see Enum table below) | Category/reason for the complaint |
| `description` | `string` | **Required.** Min 10 chars, max 2000 chars | User's explanation of the issue |

#### Allowed Complaint Types (`type` enum)
| Enum Value | Label in UI |
|---|---|
| `wrong_product` | Wrong Product Delivered |
| `damaged` | Damaged / Broken Bottle |
| `short_shipment` | Missing / Short Shipment |
| `near_expiry` | Near-Expiry Product |
| `authenticity` | Authenticity Concern |
| `late_delivery` | Late Delivery |
| `other` | Other |

### Response (`201 Created` or `200 OK`)
```json
{
  "id": "TKT-849201",
  "orderId": "ORD-20241041",
  "type": "damaged",
  "description": "3 bottles of Dior Sauvage EDT arrived shattered inside box #2.",
  "status": "Under Review",
  "createdAt": "2026-11-28T07:45:00.000Z"
}
```

*(Note: The frontend accepts either `id` or `ticketId` as the generated ticket identifier)*.

---

## 3. GET `/complaints`

Fetches complaints for the wholesaler analytics dashboard and charts.

### Query Parameters (all optional for filtering)
| Parameter | Type | Example | Description |
|---|---|---|---|
| `from` | `string` (Date) | `2026-10-01` | Filter complaints on or after date (`YYYY-MM-DD`) |
| `to` | `string` (Date) | `2026-11-28` | Filter complaints on or before date (`YYYY-MM-DD`) |
| `category` | `string` (enum) | `damaged` | Filter by complaint category |
| `product` | `string` | `Dior` | Search product name (partial, case-insensitive) |
| `customerId` | `string` | `RTL-04821` | Filter by customer / retailer ID |

### Response (`200 OK`)
An array of `ComplaintItem` objects:

```json
[
  {
    "id": "CMP-001",
    "orderId": "ORD-20241041",
    "customerId": "RTL-04821",
    "customerName": "Aroma Luxe Retail",
    "product": "Chanel No.5 EDP 100ml",
    "category": "damaged",
    "date": "2026-11-21",
    "description": "Broken bottle during transit.",
    "status": "under_review"
  },
  {
    "id": "CMP-002",
    "orderId": "ORD-20241041",
    "customerId": "RTL-04821",
    "customerName": "Aroma Luxe Retail",
    "product": "Dior Sauvage EDT 60ml",
    "category": "short_shipment",
    "date": "2026-11-22",
    "description": "2 bottles missing.",
    "status": "resolved"
  }
]
```

### ComplaintItem Field Definitions
| Field | Type | Description |
|---|---|---|
| `id` | `string` | **Required.** Ticket/complaint identifier (e.g. `"CMP-001"` or `"TKT-849201"`) |
| `orderId` | `string` | **Required.** Associated order ID |
| `customerId` | `string` | Retailer ID (e.g. `"RTL-04821"`) |
| `customerName` | `string` | Retailer business name (e.g. `"Aroma Luxe Retail"`) |
| `product` | `string` | **Required.** Product name affected (e.g. `"Chanel No.5 EDP 100ml"`) |
| `category` | `string` | **Required.** One of the category enums (`damaged`, `wrong_product`, etc.) |
| `date` | `string` | **Required.** Complaint date in `YYYY-MM-DD` format |
| `description` | `string` | Optional issue description |
| `status` | `string` | Ticket status (`"under_review"`, `"resolved"`, `"pending"`) |

---

## Error Handling Standard

When an error occurs (e.g. `400 Bad Request`, `404 Not Found`, `500 Internal Server Error`), the API should return a JSON response with a `message` string:

```json
{
  "message": "Order ORD-20241041 was not found",
  "errors": [
    {
      "field": "description",
      "issue": "Must be at least 10 characters long"
    }
  ]
}
```

The frontend checks `res.ok`; if false, it reads `error.message` and displays it to the user.

---

## TypeScript Definitions (For Backend Reference)

```typescript
export type ComplaintCategory =
  | 'wrong_product'
  | 'damaged'
  | 'short_shipment'
  | 'near_expiry'
  | 'authenticity'
  | 'late_delivery'
  | 'other';

export interface Order {
  id: string;
  date: string;
  total: string;
  status: string;
  items: string[];
}

export interface CreateComplaintRequest {
  type: ComplaintCategory;
  description: string;
}

export interface ComplaintTicket {
  id: string;
  orderId: string;
  type: ComplaintCategory;
  description: string;
  status: string;
  createdAt: string;
}

export interface ComplaintItem {
  id: string;
  orderId: string;
  customerId?: string;
  customerName?: string;
  product: string;
  category: ComplaintCategory;
  date: string;
  description?: string;
  status?: string;
}
```
