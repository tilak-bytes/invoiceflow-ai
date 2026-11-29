# InvoiceFlow AI

**InvoiceFlow AI** is a full-stack MERN + Gemini AI web application that automates invoice verification against Purchase Orders (POs). Users can upload invoice PDFs, inspect AI-extracted structured fields, review PO matching and deterministic validation checks, and receive an explainable final decision (`APPROVED`, `REJECTED`, or `NEEDS REVIEW`).

---

## Tech Stack

- **Frontend:** React.js (Vite), Tailwind CSS, React Router, Axios, Lucide React
- **Backend:** Node.js, Express.js, Multer, `pdf-parse`
- **Database:** MongoDB + Mongoose
- **AI Extraction:** Google Gemini API via the official `@google/genai` Node.js SDK (with a clearly labelled deterministic development fallback when `GEMINI_API_KEY` is not set)

---

## Project Structure

```text
Zamp AI Project/
├── backend/
│   ├── sample-invoices/          # Generated realistic sample PDFs (normal + edge cases)
│   ├── src/
│   │   ├── config/db.js          # MongoDB connection
│   │   ├── controllers/          # Express route handlers
│   │   ├── models/               # Mongoose schemas (Vendor, PurchaseOrder, Invoice)
│   │   ├── routes/               # Express API routes
│   │   ├── seed/seedData.js      # Seeds vendors, POs, and sample invoice PDFs
│   │   ├── services/             # PDF extraction, Gemini AI, deterministic validation
│   │   ├── tests/                # End-to-end backend workflow verification script
│   │   └── server.js             # Express entry point
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── api/invoiceApi.js     # Axios API client
│   │   ├── components/           # Layout & status badges
│   │   ├── pages/                # Dashboard, Upload Invoice, Processing Results, History
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   └── package.json
└── README.md
```

---

## Prerequisites

- **Node.js** (v18+ recommended)
- **MongoDB** running locally (default `mongodb://127.0.0.1:27017/invoiceflow_ai`) or a MongoDB Atlas URI
- **Google Gemini API Key** (from [Google AI Studio](https://aistudio.google.com/))

---

## Setup & Installation

### 1. Backend Setup

```bash
cd backend
npm install
```

Create a `.env` file in `backend/` (you can copy `backend/.env.example`):

```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/invoiceflow_ai
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.5-flash-lite
AMOUNT_TOLERANCE_PERCENT=2
AMOUNT_TOLERANCE_ABS=5
MAX_UPLOAD_SIZE_MB=10
```

> **Note on Gemini API Key:** If `GEMINI_API_KEY` is left empty or set to the placeholder, the backend automatically uses a clearly labelled `DEV_FALLBACK` parser for local testing and never pretends fallback output came from Gemini AI.

### 2. Seed Sample Data & Sample Invoice PDFs

Ensure MongoDB is running, then run:

```bash
cd backend
npm run seed
```

This inserts:
- **3 Approved Vendors:** `Apex Office Supplies`, `NovaTech Hardware`, `Summit Cloud Services`
- **1 Unapproved Vendor:** `ShadowPrint Logistics`
- **5 Purchase Orders:** `PO-2026-101` through `PO-2026-105`
- **6 Sample Invoice PDFs** in `backend/sample-invoices/` for testing normal and edge-case flows.

To reset previously processed invoices as well:

```bash
node src/seed/seedData.js --reset-invoices
```

### 3. Frontend Setup

```bash
cd frontend
npm install
```

---

## Running the Application

Start the backend server (from `backend/`):

```bash
npm run dev
```

Start the frontend dev server (from `frontend/`):

```bash
npm run dev
```

Open `http://localhost:5173` in your browser. Vite proxies `/api/*` requests to `http://localhost:5000`.

---

## Testing the Core Workflow & Edge Cases

You can run the automated backend workflow verification script:

```bash
cd backend
npm run test:workflows
```

Or test manually in the UI using the PDFs generated in `backend/sample-invoices/`:

1. `01-normal-approved-apex.pdf` — Normal matching invoice (`PO-2026-101`, `$1,540.00`) → **APPROVED**
2. `02-edge-amount-mismatch-novatech.pdf` — Amount differs from `PO-2026-102` beyond tolerance → **NEEDS REVIEW**
3. `03-edge-missing-info-summit.pdf` — Missing PO number & total amount → **NEEDS REVIEW**
4. `04-unapproved-vendor-shadowprint.pdf` — Unapproved vendor (`ShadowPrint Logistics`) → **REJECTED**
5. `05-edge-duplicate-apex.pdf` — Same vendor + invoice number as `01` submitted again → **REJECTED** (Duplicate warning)
6. `06-unreadable-scanned-empty.pdf` — Blank/unreadable PDF → **NEEDS REVIEW**

---

## Decision Rules

- **REJECTED:** Confirmed duplicate invoice (same vendor + invoice number) OR vendor is explicitly `UNAPPROVED`.
- **NEEDS REVIEW:** Unreadable/scanned PDF, Gemini extraction failure, missing required fields (`invoiceNumber`, `vendorName`, `poNumber`, `totalAmount`), unknown vendor, missing PO, line item mismatch, or amount mismatch beyond configured tolerance.
- **APPROVED:** All required fields present, vendor is `APPROVED`, matching PO exists, line items & financial amounts pass within tolerance, and no duplicate exists.
