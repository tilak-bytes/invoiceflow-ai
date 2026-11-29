# InvoiceFlow AI

> Automated AI-powered invoice extraction, Purchase Order matching, and deterministic financial verification built on the MERN stack + Google Gemini AI.

[![Live App](https://img.shields.io/badge/Live_Demo-Vercel-4F46E5?style=for-the-badge&logo=vercel&logoColor=white)](https://invoiceflow-ai-frontend.vercel.app/)
[![Backend API](https://img.shields.io/badge/API_Health-Vercel-10B981?style=for-the-badge&logo=vercel&logoColor=white)](https://invoiceflow-ai-api.vercel.app/api/health)
[![MongoDB Atlas](https://img.shields.io/badge/Database-MongoDB_Atlas-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/atlas)
[![Gemini AI](https://img.shields.io/badge/AI-Gemini_3.5_Flash_Lite-4285F4?style=for-the-badge&logo=google&logoColor=white)](https://ai.google.dev/)

---

## Live Deployment

| Component | URL |
| :--- | :--- |
| **Live Web App (Frontend)** | https://invoiceflow-ai-frontend.vercel.app/ |
| **Backend REST API** | https://invoiceflow-ai-api.vercel.app/ |
| **API Health Check** | https://invoiceflow-ai-api.vercel.app/api/health |

---

## What It Does

Companies receive vendor invoices as PDFs and must verify them against internal Purchase Orders (POs) before payment. **InvoiceFlow AI** automates this end-to-end:

1. **Upload Invoice PDF** — Drag-and-drop or browse PDF invoices (validated for type and size, parsed in-memory without local disk storage).
2. **Extract Structured Data with Gemini AI** — Extracts `invoiceNumber`, `vendorName`, `invoiceDate`, `poNumber`, `subtotal`, `taxAmount`, `totalAmount`, `lineItems`, and `missingFields` using `@google/genai` structured JSON output. *(Includes a clearly labelled `DEV_FALLBACK` parser when `GEMINI_API_KEY` is omitted locally.)*
3. **Match Against Purchase Orders** — Looks up the extracted PO in MongoDB and cross-checks vendor name, line item descriptions, quantities, unit prices, and total amount.
4. **Deterministic Validation Engine** — Runs backend business rules (never letting the LLM approve payments on its own) and checks for duplicates, unapproved vendors, missing fields, and amount tolerance (`2%` or `$5`).
5. **Explainable Decision & Audit Trail** — Generates **`APPROVED`**, **`REJECTED`**, or **`NEEDS REVIEW`** with a clear human-readable explanation and saves the complete report in MongoDB.

---

## Processing Pipeline

```mermaid
flowchart LR
    A["1. Upload PDF"] --> B["2. Extract Text (pdfjs-dist)"]
    B -->|Unreadable / Scanned| R1["NEEDS REVIEW"]
    B -->|Readable Text| C["3. Gemini AI JSON Extraction"]
    C -->|API Error| R1
    C -->|Structured Data| D["4. PO & Vendor Lookup (MongoDB)"]
    D --> E{"5. Deterministic Validation"}
    E -->|Duplicate or Unapproved Vendor| R2["REJECTED"]
    E -->|Missing Fields / No PO / Amount Mismatch| R1
    E -->|All Checks Pass| R3["APPROVED"]
    R1 --> F["Save Full Report to MongoDB"]
    R2 --> F
    R3 --> F
```

### Decision Rules

| Decision | Trigger Conditions |
| :--- | :--- |
| **APPROVED** | All required fields present, vendor is `APPROVED`, matching PO found, line items & total within tolerance, and not a duplicate. |
| **REJECTED** | Confirmed duplicate invoice (same vendor + invoice number) **or** vendor is explicitly marked `UNAPPROVED`. |
| **NEEDS REVIEW** | Unreadable/scanned PDF, missing required fields, unknown vendor, missing PO, line item mismatch, amount mismatch beyond tolerance, or AI extraction error. |

---

## Application Pages

1. **Dashboard (`/`)** — Live MongoDB KPIs (Total Processed, Approved, Rejected, Needs Review) and recent processing history.
2. **Upload Invoice (`/upload`)** — Drag-and-drop PDF uploader, file validation, live pipeline state, plus a **Reference POs / Add PO** modal to inspect or register new Vendors & POs in MongoDB.
3. **Processing Results (`/results/:id`)** — Prominent decision banner, 5-stage pipeline timeline, extracted invoice fields, matched PO comparison, and per-check validation badges (`Passed` / `Failed` / `Warning`).
4. **Invoice History (`/history`)** — Full MongoDB history with search (Invoice #, Vendor, PO #) and status filters.

---

## Tech Stack

- **Frontend:** React 18, Vite, Tailwind CSS, React Router, Axios, Lucide React
- **Backend:** Node.js, Express.js, Multer (`memoryStorage`), `pdfjs-dist`
- **Database:** MongoDB Atlas + Mongoose
- **AI:** Google Gemini API (`@google/genai`, `gemini-3.5-flash-lite`)
- **Hosting:** Vercel (Frontend + Serverless Express Backend) & MongoDB Atlas

---

## Sample Test Invoices (Normal & Edge Cases)

Ready-to-test PDFs are included in [`backend/sample-invoices/`](./backend/sample-invoices):

| Sample PDF | Scenario Tested | Expected Decision |
| :--- | :--- | :--- |
| `01-normal-approved-apex.pdf` | Matches `PO-2026-101` (`Apex Office Supplies`, `$1,540.00`) | **APPROVED** |
| `02-edge-amount-mismatch-novatech.pdf` | Amount (`$3,888.00`) exceeds `PO-2026-102` (`$3,456.00`) tolerance | **NEEDS REVIEW** |
| `03-edge-missing-info-summit.pdf` | Missing `PO Number` and `Total Amount` | **NEEDS REVIEW** |
| `04-unapproved-vendor-shadowprint.pdf` | Vendor `ShadowPrint Logistics` is `UNAPPROVED` | **REJECTED** |
| `05-edge-duplicate-apex.pdf` | Same vendor + invoice `#` as `01` submitted again | **REJECTED** |
| `06-unreadable-scanned-empty.pdf` | Blank / scanned PDF with no extractable text | **NEEDS REVIEW** |

---

## Project Structure

```text
├── backend/
│   ├── api/index.js              # Vercel serverless entry point
│   ├── sample-invoices/          # 6 generated sample PDFs for testing
│   ├── src/
│   │   ├── config/db.js          # MongoDB connection (with SRV DNS fallback)
│   │   ├── controllers/          # Express route handlers
│   │   ├── models/               # Vendor, PurchaseOrder, Invoice schemas
│   │   ├── routes/               # /api/invoices routes
│   │   ├── seed/seedData.js      # Seeds vendors, POs, and sample PDFs
│   │   ├── services/             # pdfService, geminiService, validationService
│   │   ├── tests/                # Backend workflow verification script
│   │   └── server.js             # Express app + CORS configuration
│   ├── .env.example
│   └── vercel.json
├── frontend/
│   ├── src/
│   │   ├── api/invoiceApi.js     # Axios client (uses VITE_API_URL)
│   │   ├── components/           # Layout & status badges
│   │   └── pages/                # Dashboard, Upload, Processing Results, History
│   ├── .env.example
│   └── vercel.json               # SPA routing rewrites
└── README.md
```

---

## Running Locally

### 1. Backend Setup
```bash
cd backend
npm install
cp .env.example .env
```
Edit `backend/.env` with your `MONGODB_URI` and `GEMINI_API_KEY`, then seed sample data:
```bash
npm run seed          # Seeds 4 vendors, 5 POs, and 6 sample PDFs
# or use safe upsert mode for an existing Atlas DB:
node src/seed/seedData.js --safe
```
Start the backend:
```bash
npm run dev
```

### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

### 3. Run Automated Backend Workflow Tests
```bash
cd backend
npm run test:workflows
```
