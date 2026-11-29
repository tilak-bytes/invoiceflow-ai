import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ArrowLeft,
  Upload,
  FileText,
  Sparkles,
  Info,
} from "lucide-react";
import { fetchInvoiceById, fetchInvoices } from "../api/invoiceApi";
import { DecisionBadge, ValidationBadge } from "../components/StatusBadge";

function formatCurrency(val) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return "Missing";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(Number(val));
}

const DECISION_BANNER = {
  APPROVED: "border-emerald-200 bg-emerald-50/70",
  REJECTED: "border-rose-200 bg-rose-50/70",
  "NEEDS REVIEW": "border-amber-200 bg-amber-50/70",
};

const STAGE_ICON = {
  COMPLETED: { Icon: CheckCircle2, color: "text-emerald-600 bg-emerald-50 border-emerald-200" },
  WARNING: { Icon: AlertTriangle, color: "text-amber-600 bg-amber-50 border-amber-200" },
  FAILED: { Icon: XCircle, color: "text-rose-600 bg-rose-50 border-rose-200" },
};

export default function ProcessingResults() {
  const { id } = useParams();
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        if (id) {
          const data = await fetchInvoiceById(id);
          if (active) setInvoice(data.invoice);
        } else {
          // If user opens /results directly, show most recent processed invoice
          const listData = await fetchInvoices();
          const latest = listData.invoices?.[0];
          if (latest?._id) {
            const detail = await fetchInvoiceById(latest._id);
            if (active) setInvoice(detail.invoice);
          } else if (active) {
            setInvoice(null);
          }
        }
      } catch (err) {
        if (active) {
          setError(err.response?.data?.error || "Unable to load invoice processing report.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
        Loading processing report...
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-700">
          {error}
        </div>
        <Link
          to="/history"
          className="inline-flex items-center gap-2 text-sm font-medium text-indigo-600 hover:text-indigo-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Invoice History
        </Link>
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-12 text-center shadow-sm">
        <FileText className="mx-auto h-10 w-10 text-slate-300" />
        <h2 className="mt-3 text-base font-semibold text-slate-900">No Processing Report Selected</h2>
        <p className="mt-1 text-sm text-slate-500">
          Upload an invoice PDF to see AI extraction, PO matching, and validation results.
        </p>
        <Link
          to="/upload"
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <Upload className="h-4 w-4" />
          Upload Invoice
        </Link>
      </div>
    );
  }

  const ext = invoice.extractedData || {};
  const po = invoice.matchedPO;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Link to="/history" className="hover:text-indigo-600 inline-flex items-center gap-1">
              <ArrowLeft className="h-3.5 w-3.5" />
              History
            </Link>
            <span>/</span>
            <span className="truncate max-w-xs">{invoice.fileName}</span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Processing Results
          </h1>
        </div>
        <Link
          to="/upload"
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 self-start sm:self-auto"
        >
          <Upload className="h-4 w-4" />
          Process Another Invoice
        </Link>
      </div>

      {/* Prominent Final Decision Banner */}
      <div
        className={`rounded-xl border p-6 shadow-sm ${
          DECISION_BANNER[invoice.decision] || DECISION_BANNER["NEEDS REVIEW"]
        }`}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Final Decision
              </span>
              <DecisionBadge decision={invoice.decision} size="lg" />
            </div>
            <p className="text-sm font-medium text-slate-800 max-w-3xl">{invoice.decisionReason}</p>
          </div>
          <div className="text-xs text-slate-600 sm:text-right shrink-0 space-y-1">
            <div>
              Extraction:{" "}
              <span className="font-semibold text-slate-800">
                {invoice.extractionMode === "GEMINI_API"
                  ? "Gemini AI"
                  : invoice.extractionMode === "DEV_FALLBACK"
                  ? "Dev Fallback Parser"
                  : "Failed / Unreadable"}
              </span>
            </div>
            <div>Processed: {new Date(invoice.processedAt || invoice.createdAt).toLocaleString()}</div>
          </div>
        </div>
      </div>

      {invoice.extractionMode === "DEV_FALLBACK" && (
        <div className="flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs text-indigo-800">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
          <span>
            <strong>Development Fallback Mode:</strong> <code>GEMINI_API_KEY</code> is not set in{" "}
            <code>backend/.env</code>, so structured fields were extracted using the deterministic
            development parser rather than Gemini AI.
          </span>
        </div>
      )}

      {/* 5-Stage Processing Pipeline */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Processing Pipeline</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          End-to-end execution stages recorded by the backend
        </p>
        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-5">
          {(invoice.processingStages || []).map((stage) => {
            const cfg = STAGE_ICON[stage.status] || STAGE_ICON.WARNING;
            const { Icon } = cfg;
            return (
              <div
                key={stage.step}
                className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Step {stage.step}
                    </span>
                    <span className={`inline-flex rounded-full border p-1 ${cfg.color}`}>
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <h3 className="mt-2 text-xs font-semibold text-slate-900">{stage.name}</h3>
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-slate-600">{stage.detail}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Extracted Data & Matched PO Side-by-Side */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Extracted Invoice Information */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Extracted Invoice Data</h2>
              <p className="text-xs text-slate-500">Structured fields parsed from uploaded PDF</p>
            </div>
            <Sparkles className="h-4 w-4 text-indigo-600" />
          </div>

          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs font-medium text-slate-500">Invoice Number</dt>
              <dd className="mt-1 font-medium text-slate-900">
                {ext.invoiceNumber || <span className="text-rose-600">Missing</span>}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Vendor Name</dt>
              <dd className="mt-1 font-medium text-slate-900">
                {ext.vendorName || <span className="text-rose-600">Missing</span>}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Invoice Date</dt>
              <dd className="mt-1 font-medium text-slate-900">
                {ext.invoiceDate || <span className="text-amber-600">Missing</span>}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">PO Number</dt>
              <dd className="mt-1 font-medium text-slate-900">
                {ext.poNumber || <span className="text-rose-600">Missing</span>}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Subtotal</dt>
              <dd className="mt-1 font-medium text-slate-900">{formatCurrency(ext.subtotal)}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Tax</dt>
              <dd className="mt-1 font-medium text-slate-900">{formatCurrency(ext.taxAmount)}</dd>
            </div>
            <div className="col-span-2 border-t border-slate-100 pt-3 flex items-center justify-between">
              <dt className="text-sm font-semibold text-slate-700">Total Amount</dt>
              <dd className="text-lg font-semibold text-slate-900">
                {formatCurrency(ext.totalAmount)}
              </dd>
            </div>
          </dl>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Extracted Line Items
            </h3>
            {ext.lineItems && ext.lineItems.length > 0 ? (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-3 py-2 font-medium">Description</th>
                      <th className="px-3 py-2 font-medium text-right">Qty</th>
                      <th className="px-3 py-2 font-medium text-right">Unit</th>
                      <th className="px-3 py-2 font-medium text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ext.lineItems.map((item, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2 text-slate-800">{item.description}</td>
                        <td className="px-3 py-2 text-right text-slate-700">{item.quantity}</td>
                        <td className="px-3 py-2 text-right text-slate-700">
                          {formatCurrency(item.unitPrice)}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-slate-900">
                          {formatCurrency(item.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic">No line items extracted.</p>
            )}
          </div>
        </section>

        {/* Matched Purchase Order */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Matched Purchase Order</h2>
            <p className="text-xs text-slate-500">Reference PO record retrieved from MongoDB</p>
          </div>

          {po && po.poNumber ? (
            <>
              <dl className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-xs font-medium text-slate-500">PO Number</dt>
                  <dd className="mt-1 font-medium text-indigo-700">{po.poNumber}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">PO Vendor</dt>
                  <dd className="mt-1 font-medium text-slate-900">{po.vendorName}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">Order Date</dt>
                  <dd className="mt-1 font-medium text-slate-900">{po.orderDate}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">Subtotal / Tax</dt>
                  <dd className="mt-1 font-medium text-slate-900">
                    {formatCurrency(po.subtotal)} / {formatCurrency(po.taxAmount)}
                  </dd>
                </div>
                <div className="col-span-2 border-t border-slate-100 pt-3 flex items-center justify-between">
                  <dt className="text-sm font-semibold text-slate-700">Expected PO Total</dt>
                  <dd className="text-lg font-semibold text-slate-900">
                    {formatCurrency(po.expectedTotal)}
                  </dd>
                </div>
              </dl>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  PO Line Items
                </h3>
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-3 py-2 font-medium">Description</th>
                        <th className="px-3 py-2 font-medium text-right">Qty</th>
                        <th className="px-3 py-2 font-medium text-right">Unit</th>
                        <th className="px-3 py-2 font-medium text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(po.lineItems || []).map((item, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2 text-slate-800">{item.description}</td>
                          <td className="px-3 py-2 text-right text-slate-700">{item.quantity}</td>
                          <td className="px-3 py-2 text-right text-slate-700">
                            {formatCurrency(item.unitPrice)}
                          </td>
                          <td className="px-3 py-2 text-right font-medium text-slate-900">
                            {formatCurrency(item.total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-800">
              No matching Purchase Order found in MongoDB for PO Number{" "}
              <span className="font-semibold">{ext.poNumber || "(missing)"}</span>.
            </div>
          )}
        </section>
      </div>

      {/* Deterministic Validation Results */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Validation Results</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Deterministic backend checks for required fields, vendor status, PO matching, amount
          tolerance, and duplicates
        </p>

        <div className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200">
          {(invoice.validations || []).map((v) => (
            <div
              key={v.key}
              className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-sm font-medium text-slate-900">{v.label}</p>
                <p className="text-xs text-slate-600 mt-0.5">{v.detail}</p>
              </div>
              <div className="shrink-0">
                <ValidationBadge status={v.status} />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
